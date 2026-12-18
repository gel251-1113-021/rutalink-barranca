'use client';

import { io, Socket } from 'socket.io-client';
import { supabase } from './supabase';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://api.rutalink.app';

let socketInstance: Socket | null = null;
let lastAuthToken: string | undefined = undefined;

export interface LivePresenceItem {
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
  lastSeen?: number;
}

export interface LiveRoadReport {
  id: string;
  ubigeo_prov: string;
  category: 'TRAFICO' | 'ACCIDENTE' | 'OBRA' | 'CIERRE' | 'POLICIA' | 'PARADERO_LLENO';
  description?: string;
  lat: number;
  lng: number;
  upvotes: number;
  expires_at: string;
  created_at: string;
}

/**
 * Conecta o reconecta Socket.io automáticamente si el token JWT cambió (invitado -> logueado).
 */
export async function connectRealtimeSocket(ubigeo: string): Promise<Socket> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;

  if (socketInstance && lastAuthToken === token) {
    socketInstance.emit('join_province', ubigeo);
    return socketInstance;
  }

  if (socketInstance) {
    socketInstance.disconnect();
    socketInstance = null;
  }

  lastAuthToken = token;
  socketInstance = io(API_URL, {
    transports: ['websocket', 'polling'],
    auth: {
      token: token || undefined,
      ubigeo,
    },
    reconnection: true,
    reconnectionAttempts: 12,
    reconnectionDelay: 1800,
  });

  return socketInstance;
}

export function getRealtimeSocket(): Socket | null {
  return socketInstance;
}

export function disconnectRealtimeSocket(): void {
  if (socketInstance) {
    socketInstance.disconnect();
    socketInstance = null;
  }
  lastAuthToken = undefined;
}
