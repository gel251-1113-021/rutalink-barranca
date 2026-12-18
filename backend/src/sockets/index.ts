import { Server as SocketIOServer, Socket } from 'socket.io';
import { supabase } from '../config/supabase.js';
import { dbPool } from '../config/db.js';
import { PushService } from '../services/push.service.js';

const gpsThrottlingCache = new Map<string, { lastTime: number; lat: number; lng: number }>();

export interface LiveUserPresence {
  userId: string;
  userName: string;
  role: 'PASAJERO' | 'CONDUCTOR';
  ubigeo: string;
  lat: number;
  lng: number;
  heading?: number;
  driverStatus?: 'DISPONIBLE' | 'EN_RUTA' | 'LLENO' | 'FUERA_SERVICIO' | 'PAUSA';
  driverMessage?: string;
  freeSeats?: number;
  totalSeats?: number;
  seatLayout?: any[];
  vehicleId?: string;
  plate?: string;
  brandModel?: string;
  vehicleType?: string;
  phone?: string;
  groupId?: string;
  groupName?: string;
  socketId: string;
  lastSeen: number;
}

const liveUsersPresence = new Map<string, LiveUserPresence>();
const UBIGEO_REGEX = /^\d{4}$/;

function getProvincePresence(ubigeo: string): LiveUserPresence[] {
  return Array.from(liveUsersPresence.values()).filter((u) => u.ubigeo === ubigeo);
}

export function initializeSockets(io: SocketIOServer): void {
  // Autenticación JWT real en el handshake del socket
  io.use(async (socket: Socket, next) => {
    const token = socket.handshake.auth?.token;
    if (typeof token === 'string' && token.length > 10) {
      try {
        const { data: { user }, error } = await supabase.auth.getUser(token);
        if (!error && user) {
          socket.data.user = {
            id: user.id,
            email: user.email || '',
            role: user.user_metadata?.active_role || 'PASAJERO',
          };
        }
      } catch {
        // Invitado en modo solo lectura
      }
    }
    next();
  });

  io.on('connection', (socket: Socket) => {
    const authUserId: string | undefined = socket.data.user?.id;
    const initialUbigeo =
      typeof socket.handshake.auth?.ubigeo === 'string' &&
      UBIGEO_REGEX.test(socket.handshake.auth.ubigeo)
        ? socket.handshake.auth.ubigeo
        : '1502';

    socket.data.ubigeo = initialUbigeo;
    socket.join(`province_${initialUbigeo}`);

    // Solo usuarios autenticados con JWT válido entran a su sala privada
    if (authUserId) {
      socket.join(`user_${authUserId}`);
    }

    socket.emit('user_presence_updated', getProvincePresence(initialUbigeo));

    // Cambio dinámico de provincia (transición multi-provincia en el día)
    socket.on('join_province', (ubigeo: string) => {
      if (typeof ubigeo !== 'string' || !UBIGEO_REGEX.test(ubigeo)) return;
      const prev = socket.data.ubigeo;
      if (prev && prev !== ubigeo) {
        socket.leave(`province_${prev}`);
      }
      socket.data.ubigeo = ubigeo;
      socket.join(`province_${ubigeo}`);
      socket.emit('user_presence_updated', getProvincePresence(ubigeo));
    });

    socket.on('join_group', (groupId: string) => {
      if (typeof groupId === 'string' && groupId.length > 0) {
        socket.join(`group_${groupId}`);
      }
    });

    socket.on('join_trip', (tripId: string) => {
      if (authUserId && typeof tripId === 'string' && tripId.length > 0) {
        socket.join(`trip_${tripId}`);
      }
    });

    // Presencia GPS en vivo (solo usuario autenticado; usa su authUserId real, nunca suplantable)
    socket.on(
      'user_start_broadcast',
      (presence: {
        userName: string;
        role: 'PASAJERO' | 'CONDUCTOR';
        ubigeo?: string;
        lat: number;
        lng: number;
        heading?: number;
        driverStatus?: 'DISPONIBLE' | 'EN_RUTA' | 'LLENO' | 'FUERA_SERVICIO' | 'PAUSA';
        driverMessage?: string;
        freeSeats?: number;
        totalSeats?: number;
        seatLayout?: any[];
        vehicleId?: string;
        plate?: string;
        brandModel?: string;
        vehicleType?: string;
        phone?: string;
        groupId?: string;
        groupName?: string;
      }) => {
        if (!authUserId || isNaN(presence.lat) || isNaN(presence.lng)) return;
        const ubigeo =
          presence.ubigeo && UBIGEO_REGEX.test(presence.ubigeo)
            ? presence.ubigeo
            : socket.data.ubigeo || '1502';

        const record: LiveUserPresence = {
          ...presence,
          userId: authUserId,
          ubigeo,
          socketId: socket.id,
          lastSeen: Date.now(),
        };
        liveUsersPresence.set(authUserId, record);
        if (record.groupId) {
          socket.join(`group_${record.groupId}`);
        }
        io.to(`province_${ubigeo}`).emit('user_presence_updated', getProvincePresence(ubigeo));
      }
    );

    socket.on(
      'user_update_coords',
      (data: { lat: number; lng: number; heading?: number; ubigeo?: string; driverStatus?: 'DISPONIBLE' | 'PAUSA'; groupId?: string; groupName?: string }) => {
        if (!authUserId || isNaN(data.lat) || isNaN(data.lng)) return;
        const existing = liveUsersPresence.get(authUserId);
        if (!existing) return;

        const prevUbigeo = existing.ubigeo;
        const nextUbigeo =
          data.ubigeo && UBIGEO_REGEX.test(data.ubigeo) ? data.ubigeo : prevUbigeo;

        existing.lat = data.lat;
        existing.lng = data.lng;
        existing.ubigeo = nextUbigeo;
        if (data.heading !== undefined) existing.heading = data.heading;
        if (data.driverStatus) existing.driverStatus = data.driverStatus;
        if (data.groupId !== undefined) existing.groupId = data.groupId;
        if (data.groupName !== undefined) existing.groupName = data.groupName;
        existing.lastSeen = Date.now();
        liveUsersPresence.set(authUserId, existing);

        if (prevUbigeo !== nextUbigeo) {
          io.to(`province_${prevUbigeo}`).emit('user_presence_removed', { userId: authUserId });
          io.to(`province_${nextUbigeo}`).emit('user_presence_updated', getProvincePresence(nextUbigeo));
        } else {
          io.to(`province_${nextUbigeo}`).emit('user_presence_single_moved', existing);
        }
      }
    );

    socket.on('user_stop_broadcast', () => {
      if (!authUserId) return;
      const existing = liveUsersPresence.get(authUserId);
      if (existing) {
        liveUsersPresence.delete(authUserId);
        io.to(`province_${existing.ubigeo}`).emit('user_presence_removed', { userId: authUserId });
      }
    });

    // Tracking GPS de vehículo con throttling (5s / >15m) + verificación de propiedad (owner_id)
    socket.on(
      'driver_gps_update',
      async (data: { vehicleId: string; lat: number; lng: number; heading?: number; ubigeo?: string }) => {
        if (!authUserId || !data.vehicleId || isNaN(data.lat) || isNaN(data.lng)) return;

        const now = Date.now();
        const prev = gpsThrottlingCache.get(data.vehicleId);
        let shouldBroadcast = !prev;

        if (prev) {
          const timeDiff = (now - prev.lastTime) / 1000;
          const latDiff = Math.abs(data.lat - prev.lat) * 111320;
          const lngDiff = Math.abs(data.lng - prev.lng) * 111320 * Math.cos((data.lat * Math.PI) / 180);
          const distMeters = Math.sqrt(latDiff * latDiff + lngDiff * lngDiff);
          if (timeDiff >= 5 || distMeters >= 15) shouldBroadcast = true;
        }

        if (!shouldBroadcast) return;
        gpsThrottlingCache.set(data.vehicleId, { lastTime: now, lat: data.lat, lng: data.lng });

        const ubigeo =
          data.ubigeo && UBIGEO_REGEX.test(data.ubigeo)
            ? data.ubigeo
            : socket.data.ubigeo || '1502';

        try {
          const updated = await dbPool.query(
            `
            UPDATE public.vehicles
            SET current_location = ST_SetSRID(ST_MakePoint($1, $2), 4326),
                current_heading = $3,
                ubigeo_prov = $4,
                last_location_update = NOW()
            WHERE id = $5 AND owner_id = $6
            RETURNING id;
            `,
            [data.lng, data.lat, data.heading || null, ubigeo, data.vehicleId, authUserId]
          );

          if (updated.rowCount && updated.rowCount > 0) {
            io.to(`province_${ubigeo}`).emit('vehicle_moved', {
              vehicleId: data.vehicleId,
              latitude: data.lat,
              longitude: data.lng,
              heading: data.heading || 0,
              ubigeo,
              updatedAt: new Date().toISOString(),
            });
          }
        } catch (e) {
          console.error('[Socket GPS Update Error]:', e);
        }
      }
    );

    // Control táctil de cabina en vivo (verificando owner_id)
    socket.on('toggle_cabin_seat', async (data: { vehicleId: string; seatLayout: any[] }) => {
      if (!authUserId || !data.vehicleId || !Array.isArray(data.seatLayout)) return;
      const ubigeo = socket.data.ubigeo || '1502';

      try {
        const updated = await dbPool.query(
          `
          UPDATE public.vehicles
          SET seat_layout = $1::jsonb,
              last_location_update = NOW()
          WHERE id = $2 AND owner_id = $3
          RETURNING id;
          `,
          [JSON.stringify(data.seatLayout), data.vehicleId, authUserId]
        );

        if (updated.rowCount && updated.rowCount > 0) {
          const passengerSeats = data.seatLayout.filter((s: any) => s?.type === 'passenger');
          const freeSeats = passengerSeats.filter((s: any) => s?.status === 'free').length;
          const totalSeats = passengerSeats.length;

          // Actualizar también la presencia en vivo del conductor para que los avatares y el visor de pasajeros reflejen asientos al instante
          const existing = liveUsersPresence.get(authUserId);
          if (existing) {
            existing.freeSeats = freeSeats;
            existing.totalSeats = totalSeats;
            existing.seatLayout = data.seatLayout;
            existing.driverStatus = freeSeats === 0 && totalSeats > 0 ? 'LLENO' : existing.driverStatus === 'LLENO' ? 'DISPONIBLE' : existing.driverStatus;
            existing.lastSeen = Date.now();
            liveUsersPresence.set(authUserId, existing);
            io.to(`province_${existing.ubigeo}`).emit('user_presence_single_moved', existing);
          }

          io.to(`province_${ubigeo}`).emit('cabin_seat_updated', {
            vehicleId: data.vehicleId,
            seatLayout: data.seatLayout,
            freeSeats,
            totalSeats,
            updatedAt: new Date().toISOString(),
          });
        }
      } catch (e) {
        console.error('[Socket Seat Toggle Error]:', e);
      }
    });

    // Publicación de estado diario y mensaje del conductor en tiempo real
    socket.on(
      'driver_publish_status',
      async (data: {
        vehicleId: string;
        status: 'DISPONIBLE' | 'EN_RUTA' | 'LLENO' | 'FUERA_SERVICIO';
        note?: string;
        cargoStatus?: string;
      }) => {
        if (!authUserId || !data.vehicleId) return;
        const ubigeo = socket.data.ubigeo || '1502';

        try {
          const updated = await dbPool.query(
            `
            UPDATE public.vehicles
            SET status = $1::vehicle_status,
                status_note = COALESCE($2, status_note),
                cargo_status = COALESCE($3, cargo_status),
                updated_at = NOW()
            WHERE id = $4 AND owner_id = $5
            RETURNING id;
            `,
            [data.status, data.note ?? null, data.cargoStatus ?? null, data.vehicleId, authUserId]
          );

          if (updated.rowCount && updated.rowCount > 0) {
            const existing = liveUsersPresence.get(authUserId);
            if (existing) {
              existing.driverStatus = data.status;
              if (data.note !== undefined) existing.driverMessage = data.note;
              existing.lastSeen = Date.now();
              liveUsersPresence.set(authUserId, existing);
              io.to(`province_${existing.ubigeo}`).emit('user_presence_single_moved', existing);
            }

            io.to(`province_${ubigeo}`).emit('vehicle_status_changed', {
              vehicleId: data.vehicleId,
              status: data.status,
              note: data.note || '',
              cargoStatus: data.cargoStatus,
              updatedAt: new Date().toISOString(),
            });
          }
        } catch (e) {
          console.error('[Socket Driver Status Error]:', e);
        }
      }
    );

    // Solicitud de carrera en la provincia activa
    socket.on(
      'ride_request_broadcast',
      (data: {
        passengerName: string;
        origin: string;
        destination: string;
        proposedFare: string;
        passengerCount: number;
        hasLuggage: boolean;
        driverId?: string;
      }) => {
        if (!authUserId) return;
        const ubigeo = socket.data.ubigeo || '1502';
        const payload = {
          ...data,
          passengerId: authUserId,
          ubigeo,
          requestId: `ride_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
          createdAt: new Date().toISOString(),
        };

        if (data.driverId) {
          io.to(`user_${data.driverId}`).emit('ride_request_incoming', payload);
          PushService.sendToUser(data.driverId, {
            title: 'Nueva solicitud de carrera',
            body: `${data.origin} → ${data.destination} (S/ ${data.proposedFare})`,
            url: '/',
            tag: payload.requestId,
            ubigeo,
          }).catch(() => null);
        } else {
          io.to(`province_${ubigeo}`).emit('ride_request_incoming', payload);
        }
      }
    );

    // Respuesta del conductor al pasajero + Web Push inmediato
    socket.on(
      'ride_response_from_driver',
      (data: {
        requestId: string;
        passengerId: string;
        driverName: string;
        plate: string;
        brandModel: string;
        status: 'ACCEPTED' | 'COUNTER_OFFER' | 'REJECTED';
        offeredFare: string;
      }) => {
        if (!authUserId || !data.passengerId) return;
        const payload = {
          ...data,
          driverId: authUserId,
          timestamp: new Date().toISOString(),
        };
        io.to(`user_${data.passengerId}`).emit('ride_response_received', payload);

        if (data.status === 'ACCEPTED' || data.status === 'COUNTER_OFFER') {
          PushService.sendToUser(data.passengerId, {
            title: data.status === 'ACCEPTED' ? 'Conductor aceptó tu carrera' : 'Nueva contraoferta de pasaje',
            body: `${data.driverName} (${data.plate}) · Tarifa S/ ${data.offeredFare}`,
            url: '/',
            tag: data.requestId,
          }).catch(() => null);
        }
      }
    );

    // Señal en vivo "Estoy esperando aquí" / "Me bajo aquí" en la provincia activa
    socket.on(
      'passenger_waiting_alert',
      (data: { lat: number; lng: number; passengerName: string; note?: string }) => {
        if (!authUserId || isNaN(data.lat) || isNaN(data.lng)) return;
        const ubigeo = socket.data.ubigeo || '1502';
        io.to(`province_${ubigeo}`).emit('passenger_waiting_signal', {
          userId: authUserId,
          passengerName: data.passengerName || 'Pasajero',
          lat: data.lat,
          lng: data.lng,
          note: data.note || 'Esperando transporte aquí',
          ubigeo,
          timestamp: new Date().toISOString(),
        });
      }
    );

    socket.on(
      'passenger_dropoff_alert',
      (data: { lat: number; lng: number; passengerName: string; landmark?: string }) => {
        if (!authUserId || isNaN(data.lat) || isNaN(data.lng)) return;
        const ubigeo = socket.data.ubigeo || '1502';
        io.to(`province_${ubigeo}`).emit('passenger_dropoff_signal', {
          userId: authUserId,
          passengerName: data.passengerName || 'Pasajero',
          lat: data.lat,
          lng: data.lng,
          landmark: data.landmark || 'Me bajo aquí',
          ubigeo,
          timestamp: new Date().toISOString(),
        });
      }
    );

    // Mensajería en sala grupal (autenticada)
    socket.on('send_group_message', (data: { groupId: string; message: any }) => {
      if (!authUserId || !data.groupId || !data.message) return;
      io.to(`group_${data.groupId}`).emit('new_group_message', {
        ...data.message,
        sender_id: authUserId,
      });
    });

    // Mensajería privada 1 a 1 de carrera (autenticada)
    socket.on('send_ride_chat', (data: { targetUserId: string; message: any }) => {
      if (!authUserId || !data?.targetUserId || !data?.message) return;
      io.to(`user_${data.targetUserId}`).emit('ride_chat_message', {
        ...data.message,
        fromUserId: authUserId,
      });
    });

    socket.on('disconnect', () => {
      if (authUserId && liveUsersPresence.has(authUserId)) {
        const existing = liveUsersPresence.get(authUserId);
        liveUsersPresence.delete(authUserId);
        if (existing) {
          io.to(`province_${existing.ubigeo}`).emit('user_presence_removed', { userId: authUserId });
        }
      }
    });
  });
}
