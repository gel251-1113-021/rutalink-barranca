'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  AlertTriangle,
  Building2,
  Car,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  Copy,
  Crosshair,
  Hand,
  Layers,
  MapPin,
  MessageSquare,
  Moon,
  Navigation,
  ParkingSquare,
  Phone,
  Plus,
  Radio,
  RefreshCw,
  Ruler,
  Search,
  Shapes,
  Share2,
  ShieldAlert,
  Sun,
  Trash2,
  Undo2,
  Upload,
  User,
  X,
} from 'lucide-react';
import { useMapStore } from '../../store/useMapStore';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../lib/supabase';
import {
  connectRealtimeSocket,
  getRealtimeSocket,
  LivePresenceItem,
  LiveRoadReport,
} from '../../lib/realtimeClient';
import { StopPoint, VehicleUnit } from '../../types';
import {
  getProvinceBBox,
  getProvinceByUbigeo,
  PeruProvince,
  ProvinceHysteresisTracker,
} from '../../lib/geo/peruProvinces';
import { parsePeruvianAddress } from '../../lib/geo/addressPeru';
import { decodePlusCode, encodePlusCode, formatShortPlusCode } from '../../lib/geo/plusCodes';
import {
  calculatePathLengthMeters,
  calculatePolygonAreaSqMeters,
  estimateMinutes,
  formatArea,
  formatDistance,
} from '../../lib/geo/measure';
import ProvinceSwitcherModal from './ProvinceSwitcherModal';
import AdminEnterpriseModal from './AdminEnterpriseModal';
import LiveCabinViewerModal from './LiveCabinViewerModal';
import StopDetailsModal from './StopDetailsModal';
import CommunityGroupsModal from './CommunityGroupsModal';
import { toast } from '../../store/useToastStore';
import { playNotificationSound } from '../../lib/soundAlerts';

// Modales existentes de RutaLink integrados progresivamente
import AuthModal from '../AuthModal';
import ProfileModal from '../ProfileModal';
import DriverCockpitModal from '../Driver/DriverCockpitModal';
import VehicleDesignerModal from '../VehicleDesigner/VehicleDesignerModal';
import GroupChatModal from '../Chat/GroupChatModal';
import ActiveRidesModal, { TargetDriverForRide } from '../Trips/ActiveRidesModal';

const PeruMapEngine = dynamic(() => import('./PeruMapEngine'), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full flex items-center justify-center bg-canvas text-base font-medium text-muted">
      Iniciando motor cartográfico WebGL…
    </div>
  ),
});

type WorkspaceTab = 'explore' | 'tools' | 'mobility' | 'chronology';

interface SearchResultItem {
  id: string;
  title: string;
  subtitle: string;
  lat: number;
  lng: number;
  plusCode: string;
  source?: 'PARADERO' | 'PHOTON' | 'NOMINATIM';
  distanceMeters?: number;
}

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://api.rutalink.app';

export default function MapWorkspaceShell() {
  const { user, profile, isGuest } = useAuth();

  // Estado del mapa (Zustand)
  const activeProvince = useMapStore((s) => s.activeProvince);
  const nearbyProvinces = useMapStore((s) => s.nearbyProvinces);
  const provinceHistory = useMapStore((s) => s.provinceHistory);
  const provinceBannerMessage = useMapStore((s) => s.provinceBannerMessage);
  const userGps = useMapStore((s) => s.userGps);
  const themeMode = useMapStore((s) => s.themeMode);
  const toolMode = useMapStore((s) => s.toolMode);
  const showProvinceBoundary = useMapStore((s) => s.showProvinceBoundary);
  const showVehiclesLayer = useMapStore((s) => s.showVehiclesLayer);
  const showStopsLayer = useMapStore((s) => s.showStopsLayer);
  const selectedPoint = useMapStore((s) => s.selectedPoint);
  const measurePoints = useMapStore((s) => s.measurePoints);
  const parkingSpot = useMapStore((s) => s.parkingSpot);
  const savedPins = useMapStore((s) => s.savedPins);
  const activeLiveGroup = useMapStore((s) => s.activeLiveGroup);
  const customLayers = useMapStore((s) => s.customLayers);

  const setActiveProvince = useMapStore((s) => s.setActiveProvince);
  const hydrateSavedProvince = useMapStore((s) => s.hydrateSavedProvince);
  const hydrateSavedPins = useMapStore((s) => s.hydrateSavedPins);
  const addSavedPin = useMapStore((s) => s.addSavedPin);
  const removeSavedPin = useMapStore((s) => s.removeSavedPin);
  const setActiveLiveGroup = useMapStore((s) => s.setActiveLiveGroup);
  const updateGpsPosition = useMapStore((s) => s.updateGpsPosition);
  const clearProvinceBanner = useMapStore((s) => s.clearProvinceBanner);
  const setThemeMode = useMapStore((s) => s.setThemeMode);
  const setToolMode = useMapStore((s) => s.setToolMode);
  const toggleLayer = useMapStore((s) => s.toggleLayer);
  const setSelectedPoint = useMapStore((s) => s.setSelectedPoint);
  const undoMeasurePoint = useMapStore((s) => s.undoMeasurePoint);
  const clearMeasurePoints = useMapStore((s) => s.clearMeasurePoints);
  const saveParkingSpot = useMapStore((s) => s.saveParkingSpot);
  const clearParkingSpot = useMapStore((s) => s.clearParkingSpot);
  const addCustomLayer = useMapStore((s) => s.addCustomLayer);
  const toggleCustomLayer = useMapStore((s) => s.toggleCustomLayer);
  const removeCustomLayer = useMapStore((s) => s.removeCustomLayer);

  // Estado local de UI
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('explore');
  const [desktopPanelOpen, setDesktopPanelOpen] = useState(true);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [provinceModalOpen, setProvinceModalOpen] = useState(false);
  const [flyToTarget, setFlyToTarget] = useState<{ lat: number; lng: number; zoom?: number; ts: number } | null>(null);

  // Búsqueda inteligente
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResultItem[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  // Datos operativos de movilidad (Backend provincial + Supabase + Tiempo Real)
  const [vehicles, setVehicles] = useState<VehicleUnit[]>([]);
  const [stops, setStops] = useState<StopPoint[]>([]);
  const [liveUsers, setLiveUsers] = useState<LivePresenceItem[]>([]);
  const [liveReports, setLiveReports] = useState<LiveRoadReport[]>([]);
  const [realtimeConnected, setRealtimeConnected] = useState(false);
  const [isBroadcastingLive, setIsBroadcastingLive] = useState(false);
  const [showReportPicker, setShowReportPicker] = useState(false);
  const watchIdRef = useRef<number | null>(null);

  // Demarcación de paraderos (Solo Admin / Despachador)
  const [showDemarcateForm, setShowDemarcateForm] = useState(false);
  const [newStopName, setNewStopName] = useState('');
  const [newStopType, setNewStopType] = useState<'BASE' | 'ZONA_TRANQUILA' | 'HABITUAL'>('BASE');
  const [newStopRef, setNewStopRef] = useState('');
  const [savingStop, setSavingStop] = useState(false);
  const [stopFeedback, setStopFeedback] = useState<string | null>(null);

  // Roles delimitados reales
  const activeRole = profile?.active_role || 'PASAJERO';
  const isAdminOrDispatcher =
    !isGuest &&
    (activeRole === 'ADMIN_EMPRESA' ||
      activeRole === 'ADMIN_GRUPO_PASAJEROS' ||
      activeRole === 'ENCARGADO_PARADERO' ||
      activeRole === 'SUPERADMIN');
  const isDriverRole =
    !isGuest &&
    (activeRole === 'CONDUCTOR_AFILIADO' ||
      activeRole === 'CONDUCTOR_INDEPENDIENTE' ||
      activeRole === 'CHOFER' ||
      activeRole === 'CONDUCTOR');

  // Modales RutaLink
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [driverCockpitOpen, setDriverCockpitOpen] = useState(false);
  const [vehicleDesignerOpen, setVehicleDesignerOpen] = useState(false);
  const [groupChatOpen, setGroupChatOpen] = useState(false);
  const [activeRidesOpen, setActiveRidesOpen] = useState(false);
  const [adminEnterpriseOpen, setAdminEnterpriseOpen] = useState(false);

  // Avatar en vivo seleccionado + chat directo + visor de asientos + ficha de paradero + grupos
  const [selectedLiveUser, setSelectedLiveUser] = useState<LivePresenceItem | null>(null);
  const [directChatTarget, setDirectChatTarget] = useState<{ userId: string; userName: string } | null>(null);
  const [viewedDriverCabin, setViewedDriverCabin] = useState<LivePresenceItem | null>(null);
  const [selectedStopId, setSelectedStopId] = useState<string | null>(null);
  const [communityGroupsOpen, setCommunityGroupsOpen] = useState(false);
  const [unreadMessagesCount, setUnreadMessagesCount] = useState(0);
  const [pendingRidesCount, setPendingRidesCount] = useState(0);
  const [rideTargetDriver, setRideTargetDriver] = useState<TargetDriverForRide | null>(null);
  const [rideInitialOrigin, setRideInitialOrigin] = useState<string | undefined>(undefined);
  const [pinLabelDraft, setPinLabelDraft] = useState('');
  const [pushBannerPerm, setPushBannerPerm] = useState<'default' | 'granted' | 'denied' | 'unsupported'>('granted');

  // Pull-to-refresh táctil desde la franja superior en móviles
  const [pullStartY, setPullStartY] = useState<number | null>(null);
  const [pullOffset, setPullOffset] = useState(0);

  const hysteresisRef = useRef(new ProvinceHysteresisTracker(activeProvince.ubigeo, 2));
  const csvInputRef = useRef<HTMLInputElement | null>(null);

  // Sincronizar tema oscuro con clase HTML
  useEffect(() => {
    const root = document.documentElement;
    if (themeMode === 'night') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [themeMode]);

  // Restaurar provincia guardada (sin resetear el viewport) y estacionamiento guardado
  useEffect(() => {
    hydrateSavedProvince();
    try {
      const saved = localStorage.getItem('rutalink_parking_spot');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.lat && parsed?.lng) {
          saveParkingSpot(parsed.lat, parsed.lng, parsed.note);
        }
      }
    } catch {
      // ignorar
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Escuchar Deep-Links desde notificaciones Push del dispositivo (?open=rides | ?open=chat)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    hydrateSavedPins();
    if ('Notification' in window) {
      setPushBannerPerm(Notification.permission);
    } else {
      setPushBannerPerm('unsupported');
    }

    const handleDeepLinkUrl = (rawUrl: string) => {
      try {
        const u = new URL(rawUrl, window.location.origin);
        const open = u.searchParams.get('open');
        if (open === 'rides') {
          setActiveRidesOpen(true);
          setPendingRidesCount(0);
        } else if (open === 'chat') {
          const peerId = u.searchParams.get('peerId');
          const peerName = u.searchParams.get('peerName');
          if (peerId && peerName) {
            setDirectChatTarget({ userId: peerId, userName: peerName });
          }
          setGroupChatOpen(true);
          setUnreadMessagesCount(0);
        }
      } catch {
        // ignorar
      }
    };

    if (window.location.search.includes('open=')) {
      handleDeepLinkUrl(window.location.href);
    }

    const onSwMessage = (ev: MessageEvent) => {
      if (ev.data?.type === 'RUTALINK_NOTIFICATION_CLICK' && ev.data?.url) {
        handleDeepLinkUrl(ev.data.url);
      }
    };
    navigator.serviceWorker?.addEventListener('message', onSwMessage);
    return () => {
      navigator.serviceWorker?.removeEventListener('message', onSwMessage);
    };
  }, []);

  // Auto-ocultar aviso de cambio de provincia después de 6 segundos
  useEffect(() => {
    if (!provinceBannerMessage) return;
    const t = setTimeout(() => clearProvinceBanner(), 6000);
    return () => clearTimeout(t);
  }, [provinceBannerMessage, clearProvinceBanner]);

  // Cargar paraderos demarcados, reportes viales y vehículos de la provincia activa
  const loadProvincialMobility = useCallback(async () => {
    try {
      const [stopsRes, reportsRes, vQuery] = await Promise.all([
        fetch(`${API_URL}/api/stops`, {
          headers: { 'X-Province-Id': activeProvince.ubigeo },
        }).catch(() => null),
        fetch(`${API_URL}/api/reports`, {
          headers: { 'X-Province-Id': activeProvince.ubigeo },
        }).catch(() => null),
        supabase
          .from('vehicles')
          .select('*')
          .eq('ubigeo_prov', activeProvince.ubigeo)
          .limit(50),
      ]);

      if (stopsRes && stopsRes.ok) {
        const json = await stopsRes.json();
        if (Array.isArray(json.stops)) {
          setStops(json.stops as StopPoint[]);
        }
      }
      if (reportsRes && reportsRes.ok) {
        const json = await reportsRes.json();
        if (Array.isArray(json.reports)) {
          setLiveReports(json.reports as LiveRoadReport[]);
        }
      }
      if (Array.isArray(vQuery.data)) {
        setVehicles(vQuery.data as unknown as VehicleUnit[]);
      }
    } catch {
      // Silencioso en modo offline
    }
  }, [activeProvince.ubigeo]);

  useEffect(() => {
    loadProvincialMobility();
  }, [loadProvincialMobility]);

  // Conexión Socket.io en Tiempo Real por Provincia (visible para todos)
  useEffect(() => {
    let active = true;
    let currentSock: any = null;

    connectRealtimeSocket(activeProvince.ubigeo)
      .then((sock) => {
        if (!active) return;
        currentSock = sock;
        setRealtimeConnected(sock.connected);

        sock.on('connect', () => setRealtimeConnected(true));
        sock.on('disconnect', () => setRealtimeConnected(false));

        sock.on('user_presence_updated', (list: LivePresenceItem[]) => {
          if (Array.isArray(list)) setLiveUsers(list);
        });

        sock.on('user_presence_single_moved', (moved: LivePresenceItem) => {
          setLiveUsers((prev) => {
            const idx = prev.findIndex((u) => u.userId === moved.userId);
            if (idx === -1) return [...prev, moved];
            const next = [...prev];
            next[idx] = moved;
            return next;
          });
        });

        sock.on('user_presence_removed', (data: { userId: string }) => {
          setLiveUsers((prev) => prev.filter((u) => u.userId !== data.userId));
        });

        sock.on('live_report_created', (rep: LiveRoadReport) => {
          setLiveReports((prev) => [rep, ...prev.filter((r) => r.id !== rep.id)]);
          playNotificationSound('alert');
          toast.warning('Nueva alerta vial en tu provincia', `${rep.category.replace('_', ' ')} reportado en vivo.`);
        });

        sock.on('cabin_seat_updated', (data: { vehicleId: string; seatLayout: any[]; freeSeats?: number; totalSeats?: number }) => {
          setVehicles((prev) =>
            prev.map((v) => (v.id === data.vehicleId ? { ...v, seat_layout: data.seatLayout } : v))
          );
          setLiveUsers((prev) =>
            prev.map((u) =>
              u.vehicleId === data.vehicleId
                ? {
                    ...u,
                    seatLayout: data.seatLayout,
                    freeSeats: data.freeSeats ?? u.freeSeats,
                    totalSeats: data.totalSeats ?? u.totalSeats,
                  }
                : u
            )
          );
        });
        sock.on('vehicle_status_changed', (data: { vehicleId: string; status: string; note: string }) => {
          setVehicles((prev) =>
            prev.map((v) =>
              v.id === data.vehicleId ? ({ ...v, status: data.status as any, status_note: data.note } as any) : v
            )
          );
          if (data.note) {
            playNotificationSound('message');
            toast.info('Aviso de conductor en tu provincia', data.note);
          }
        });

        sock.on('direct_message_received', (msg: any) => {
          if (msg?.sender_id === user?.id) return;
          setUnreadMessagesCount((c) => c + 1);
          playNotificationSound('message');
          toast.info(
            `Mensaje de ${msg?.sender_name || 'Usuario'}`,
            String(msg?.message || '').slice(0, 90)
          );
        });

        sock.on('ride_request_incoming', (ride: any) => {
          if (ride?.passenger_id === user?.id) return;
          setPendingRidesCount((c) => c + 1);
          playNotificationSound('alert');
          toast.warning(
            `Nueva solicitud de ${ride?.passenger_name || 'Pasajero'}`,
            `${ride?.origin} → ${ride?.destination} · S/ ${Number(ride?.proposed_fare || 0).toFixed(2)}`
          );
        });

        sock.on('ride_response_received', (ride: any) => {
          playNotificationSound('message');
          toast.success(
            `Respuesta de ${ride?.driver_name || 'Conductor'}: ${ride?.status}`,
            ride?.driver_reply || `PIN de abordaje: ${ride?.security_pin || ''}`
          );
        });
      })
      .catch(() => null);

    return () => {
      active = false;
      if (currentSock) {
        currentSock.off('user_presence_updated');
        currentSock.off('user_presence_single_moved');
        currentSock.off('user_presence_removed');
        currentSock.off('live_report_created');
        currentSock.off('cabin_seat_updated');
        currentSock.off('vehicle_status_changed');
        currentSock.off('direct_message_received');
        currentSock.off('ride_request_incoming');
        currentSock.off('ride_response_received');
      }
    };
  }, [activeProvince.ubigeo, user?.id]);

  const myOwnVehicle = useMemo(
    () => vehicles.find((v) => v.owner_id === user?.id) || null,
    [vehicles, user?.id]
  );

  // Activar / Detener transmisión GPS en vivo (Conductor requiere vehículo propio construido)
  const toggleLiveBroadcast = () => {
    if (isGuest) {
      setAuthModalOpen(true);
      return;
    }
    const sock = getRealtimeSocket();
    if (isBroadcastingLive) {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      sock?.emit('user_stop_broadcast');
      setIsBroadcastingLive(false);
      toast.info('Transmisión detenida', 'Dejaste de compartir tu ubicación en vivo.');
      return;
    }

    if (isDriverRole && !myOwnVehicle) {
      toast.warning(
        'Primero construye tu vehículo',
        'Debes configurar tu propio gemelo digital antes de transmitir en vivo.'
      );
      setVehicleDesignerOpen(true);
      return;
    }

    const startWithCoords = (lat: number, lng: number) => {
      const seatArr = Array.isArray(myOwnVehicle?.seat_layout) ? myOwnVehicle.seat_layout : [];
      const passSeats = seatArr.filter((s: any) => s?.type === 'passenger');
      const freeCount = passSeats.filter((s: any) => s?.status === 'free').length;

      sock?.emit('user_start_broadcast', {
        userName: profile?.full_name || 'Usuario',
        role: isDriverRole ? 'CONDUCTOR' : 'PASAJERO',
        ubigeo: activeProvince.ubigeo,
        lat,
        lng,
        driverStatus: (myOwnVehicle?.status as any) || 'DISPONIBLE',
        driverMessage: (myOwnVehicle as any)?.status_note || '',
        freeSeats: passSeats.length > 0 ? freeCount : myOwnVehicle?.capacity,
        totalSeats: passSeats.length > 0 ? passSeats.length : myOwnVehicle?.capacity,
        seatLayout: seatArr,
        vehicleId: myOwnVehicle?.id,
        plate: myOwnVehicle?.plate,
        brandModel: myOwnVehicle?.brand_model,
        phone: profile?.phone || undefined,
      });
      setIsBroadcastingLive(true);
      toast.success(
        isDriverRole ? 'Unidad en vivo' : 'Señal de espera activa',
        isDriverRole
          ? `Tu unidad ${myOwnVehicle?.plate || ''} ya es visible en ${activeProvince.name}.`
          : `Los conductores cercanos en ${activeProvince.name} ya ven tu punto de espera.`
      );
    };

    const fallbackLat = userGps?.lat ?? activeProvince.center[1];
    const fallbackLng = userGps?.lng ?? activeProvince.center[0];
    startWithCoords(fallbackLat, fallbackLng);

    if (navigator.geolocation) {
      watchIdRef.current = navigator.geolocation.watchPosition(
        (pos) => {
          const { latitude, longitude, heading } = pos.coords;
          updateGpsPosition(latitude, longitude, 'real');
          sock?.emit('user_update_coords', {
            lat: latitude,
            lng: longitude,
            heading: heading ?? undefined,
            ubigeo: activeProvince.ubigeo,
          });
          if (isDriverRole && myOwnVehicle?.id) {
            sock?.emit('driver_gps_update', {
              vehicleId: myOwnVehicle.id,
              lat: latitude,
              lng: longitude,
              heading: heading ?? undefined,
              ubigeo: activeProvince.ubigeo,
            });
          }
        },
        () => null,
        { enableHighAccuracy: true, maximumAge: 5000 }
      );
    }
  };

  // Reportar incidencia vial en vivo (Tráfico, Accidente, Obra, Cierre, Policía, Paradero lleno)
  const handleQuickReport = async (
    category: 'TRAFICO' | 'ACCIDENTE' | 'OBRA' | 'CIERRE' | 'POLICIA' | 'PARADERO_LLENO'
  ) => {
    if (isGuest) {
      setAuthModalOpen(true);
      return;
    }
    const target = selectedPoint
      ? { lat: selectedPoint.lat, lng: selectedPoint.lng }
      : userGps || { lat: activeProvince.center[1], lng: activeProvince.center[0] };

    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token;
    if (!token) return;

    const res = await fetch(`${API_URL}/api/reports`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        'X-Province-Id': activeProvince.ubigeo,
      },
      body: JSON.stringify({
        category,
        lat: target.lat,
        lng: target.lng,
        description: `Reportado en ${activeProvince.name}`,
      }),
    });
    if (res.ok) {
      setShowReportPicker(false);
      toast.success(
        'Reporte publicado en vivo',
        `${category.replace('_', ' ')} visible para todos en ${activeProvince.name}.`
      );
    } else {
      toast.error('No se pudo publicar el reporte', 'Verifica tu conexión e intenta nuevamente.');
    }
  };

  // Compartir ubicación / Viaje Seguro por WhatsApp
  const handleShareSafeTrip = () => {
    const loc = userGps || (selectedPoint ? { lat: selectedPoint.lat, lng: selectedPoint.lng } : { lat: activeProvince.center[1], lng: activeProvince.center[0] });
    const pc = encodePlusCode(loc.lat, loc.lng);
    const msg = `Viaje Seguro RutaLink · Estoy en ${activeProvince.name} (${activeProvince.department}). Plus Code: ${pc} · Ver ubicación: https://rutalink.app/?lat=${loc.lat.toFixed(5)}&lng=${loc.lng.toFixed(5)}`;
    const phone = profile?.emergency_contact_phone?.replace(/\D/g, '') || '';
    const waUrl = phone
      ? `https://wa.me/${phone.startsWith('51') ? phone : `51${phone}`}?text=${encodeURIComponent(msg)}`
      : `https://wa.me/?text=${encodeURIComponent(msg)}`;
    window.open(waUrl, '_blank', 'noopener,noreferrer');
  };

  // Demarcar nuevo paradero en la provincia activa (Admin / Despachador)
  const handleDemarcateStop = async (e: React.FormEvent) => {
    e.preventDefault();
    setStopFeedback(null);
    const target = selectedPoint
      ? { lat: selectedPoint.lat, lng: selectedPoint.lng }
      : userGps || { lat: activeProvince.center[1], lng: activeProvince.center[0] };

    if (!newStopName.trim()) return;
    setSavingStop(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) {
        setStopFeedback('Inicia sesión para demarcar un paradero.');
        return;
      }

      const res = await fetch(`${API_URL}/api/stops`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'X-Province-Id': activeProvince.ubigeo,
        },
        body: JSON.stringify({
          name: newStopName.trim(),
          type: newStopType,
          address_reference: newStopRef.trim() || undefined,
          lat: target.lat,
          lng: target.lng,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error('No se pudo demarcar el paradero', json.error || 'Verifica tus permisos.');
        return;
      }

      setNewStopName('');
      setNewStopRef('');
      setShowDemarcateForm(false);
      toast.success(
        'Paradero demarcado',
        `Ya es visible en el buscador y "Cerca de mí" en ${activeProvince.name}.`
      );
      await loadProvincialMobility();
      setFlyToTarget({ lat: target.lat, lng: target.lng, zoom: 16, ts: Date.now() });
    } finally {
      setSavingStop(false);
    }
  };

  // Localizar con GPS real del dispositivo + resolución dinámica de provincia con histéresis
  const handleLocateMe = useCallback(() => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        const evalResult = hysteresisRef.current.evaluate(latitude, longitude, true);
        if (evalResult.changed) {
          setActiveProvince(evalResult.province, { lat: latitude, lng: longitude }, 'real');
        } else {
          updateGpsPosition(latitude, longitude, 'real');
        }
        setFlyToTarget({ lat: latitude, lng: longitude, zoom: 15.5, ts: Date.now() });
      },
      () => {
        // Si el usuario deniega GPS, centramos en la provincia activa
        setFlyToTarget({
          lat: activeProvince.center[1],
          lng: activeProvince.center[0],
          zoom: 13.5,
          ts: Date.now(),
        });
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }, [activeProvince.center, setActiveProvince, updateGpsPosition]);

  // Búsqueda inteligente (Normalizador Peruano + Plus Codes + Coordenadas + Nominatim acotado a la provincia)
  const handleSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const raw = searchQuery.trim();
    if (!raw) {
      setSearchResults([]);
      return;
    }

    setIsSearching(true);
    try {
      const parsed = parsePeruvianAddress(raw);

      // 1. Coordenadas directas
      if (parsed.isCoordinates && parsed.coords) {
        const { lat, lng } = parsed.coords;
        const pc = encodePlusCode(lat, lng);
        const item: SearchResultItem = {
          id: 'coord-direct',
          title: `Coordenada ${parsed.normalized}`,
          subtitle: `Plus Code ${pc}`,
          lat,
          lng,
          plusCode: pc,
        };
        setSearchResults([item]);
        setFlyToTarget({ lat, lng, zoom: 16, ts: Date.now() });
        setSelectedPoint({
          lat,
          lng,
          title: item.title,
          subtitle: item.subtitle,
          plusCode: pc,
          provinceUbigeo: activeProvince.ubigeo,
          provinceName: activeProvince.name,
        });
        return;
      }

      // 2. Plus Code completo
      if (parsed.isPlusCode) {
        const decoded = decodePlusCode(parsed.normalized);
        if (decoded) {
          const item: SearchResultItem = {
            id: 'pluscode-direct',
            title: `Plus Code ${parsed.normalized}`,
            subtitle: `${decoded.lat.toFixed(5)}, ${decoded.lng.toFixed(5)}`,
            lat: decoded.lat,
            lng: decoded.lng,
            plusCode: parsed.normalized,
          };
          setSearchResults([item]);
          setFlyToTarget({ lat: decoded.lat, lng: decoded.lng, zoom: 17, ts: Date.now() });
          setSelectedPoint({
            lat: decoded.lat,
            lng: decoded.lng,
            title: item.title,
            subtitle: item.subtitle,
            plusCode: parsed.normalized,
            provinceUbigeo: activeProvince.ubigeo,
            provinceName: activeProvince.name,
          });
          return;
        }
      }

      // 3. Motor de Geobúsqueda Provincial de 3 Niveles (Backend PostGIS + Photon + Nominatim)
      const [minLng, minLat, maxLng, maxLat] = getProvinceBBox(activeProvince, 4);
      const refLat = userGps?.lat ?? activeProvince.center[1];
      const refLng = userGps?.lng ?? activeProvince.center[0];
      const params = new URLSearchParams({
        q: parsed.normalized,
        lat: String(refLat),
        lng: String(refLng),
        bbox: `${minLng},${minLat},${maxLng},${maxLat}`,
        provinceName: activeProvince.name,
      });

      const res = await fetch(`${API_URL}/api/search?${params.toString()}`, {
        headers: { 'X-Province-Id': activeProvince.ubigeo },
      });
      if (res.ok) {
        const data = await res.json();
        const mapped: SearchResultItem[] = (data.results || []).map((r: any) => {
          const lat = Number(r.lat);
          const lng = Number(r.lng);
          return {
            id: String(r.id),
            title: r.title,
            subtitle: r.subtitle,
            lat,
            lng,
            plusCode: encodePlusCode(lat, lng),
            source: r.source,
            distanceMeters: r.distanceMeters,
          };
        });
        setSearchResults(mapped);
      }
    } catch {
      setSearchResults([]);
    } finally {
      setIsSearching(false);
    }
  };

  // Importación CSV (My Maps ligero 100% en cliente)
  const handleCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
      const points: Array<{ lat: number; lng: number; label: string }> = [];

      lines.forEach((line, index) => {
        const cols = line.split(/[,;]/).map((c) => c.trim().replace(/^"|"$/g, ''));
        if (cols.length < 2) return;
        // Acepta formato (nombre, lat, lng) o (lat, lng, nombre)
        const lat1 = parseFloat(cols[1]);
        const lng1 = parseFloat(cols[2]);
        const lat0 = parseFloat(cols[0]);
        const lng0 = parseFloat(cols[1]);

        if (!Number.isNaN(lat1) && !Number.isNaN(lng1) && Math.abs(lat1) <= 90) {
          points.push({ label: cols[0] || `Punto ${index + 1}`, lat: lat1, lng: lng1 });
        } else if (!Number.isNaN(lat0) && !Number.isNaN(lng0) && Math.abs(lat0) <= 90) {
          points.push({ label: cols[2] || `Punto ${index + 1}`, lat: lat0, lng: lng0 });
        }
      });

      if (points.length > 0) {
        const colors = ['#0D7A5F', '#D97706', '#2563EB', '#DC2626', '#7C3AED'];
        addCustomLayer({
          id: `csv_${Date.now()}`,
          name: file.name.replace(/\.csv$/i, ''),
          visible: true,
          color: colors[customLayers.length % colors.length],
          points,
        });
        setFlyToTarget({ lat: points[0].lat, lng: points[0].lng, zoom: 14, ts: Date.now() });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  // Cálculos de medición en tiempo real
  const measuredDistance = useMemo(
    () => calculatePathLengthMeters(measurePoints),
    [measurePoints]
  );
  const measuredArea = useMemo(
    () => calculatePolygonAreaSqMeters(measurePoints),
    [measurePoints]
  );

  const handleCopyPlusCode = (code: string) => {
    navigator.clipboard?.writeText(code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const quickRouteProvinces = useMemo(
    () =>
      ['1502', '1508', '0211', '1501']
        .map((u) => getProvinceByUbigeo(u))
        .filter(Boolean),
    []
  );

  // Contenido interno del panel (compartido limpiamente entre Desktop Sidebar y Mobile Sheet)
  const renderPanelContent = () => (
    <div className="flex flex-col h-full">
      {/* Pestañas principales — legibles, con buen espaciado */}
      <div className="grid grid-cols-4 gap-1 p-1.5 rounded-xl bg-subtle border border-line shrink-0">
        {(
          [
            { id: 'explore', label: 'Explorar', icon: Search },
            { id: 'tools', label: 'Mapa', icon: Ruler },
            { id: 'mobility', label: 'Movilidad', icon: Car },
            { id: 'chronology', label: 'Mi Día', icon: Clock },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`h-11 rounded-lg flex flex-col sm:flex-row items-center justify-center gap-1.5 text-xs sm:text-sm font-semibold transition-colors ${
                active
                  ? 'bg-surface text-brand shadow-sm border border-line'
                  : 'text-muted hover:text-ink'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Cuerpo con scroll limpio */}
      <div className="flex-1 overflow-y-auto pt-4 space-y-5 pr-0.5">
        {activeTab === 'explore' && (
          <>
            {/* Buscador inteligente provincial */}
            <form onSubmit={handleSearch} className="space-y-2.5">
              <label className="block text-sm font-semibold text-ink">
                Buscar en {activeProvince.name}
              </label>
              <div className="relative flex gap-2">
                <div className="relative flex-1">
                  <Search className="w-5 h-5 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Jr., Av., Mz., Plus Code o lugar…"
                    className="w-full h-12 pl-11 pr-10 rounded-xl bg-subtle/60 border border-line text-base text-ink placeholder:text-muted focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setSearchResults([]);
                      }}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-muted hover:text-ink"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={isSearching}
                  className="h-12 px-4 rounded-xl bg-brand hover:bg-brand-hover text-white text-sm font-semibold transition-colors shrink-0 disabled:opacity-60"
                >
                  {isSearching ? '…' : 'Ir'}
                </button>
              </div>
              <p className="text-[13px] text-muted leading-relaxed">
                Soporta direcciones peruanas (<span className="font-mono">Av.</span>, <span className="font-mono">Jr.</span>, <span className="font-mono">Mz.</span>, <span className="font-mono">AA.HH.</span>), Plus Codes y coordenadas.
              </p>
            </form>

            {/* Resultados de búsqueda */}
            {searchResults.length > 0 && (
              <div className="space-y-2">
                <div className="text-sm font-semibold text-ink">
                  Resultados ({searchResults.length})
                </div>
                <div className="space-y-2">
                  {searchResults.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setFlyToTarget({ lat: item.lat, lng: item.lng, zoom: 16.5, ts: Date.now() });
                        setSelectedPoint({
                          lat: item.lat,
                          lng: item.lng,
                          title: item.title,
                          subtitle: item.subtitle,
                          plusCode: item.plusCode,
                          provinceUbigeo: activeProvince.ubigeo,
                          provinceName: activeProvince.name,
                        });
                        setMobileSheetOpen(false);
                      }}
                      className="w-full text-left p-3.5 rounded-xl bg-subtle/50 hover:bg-subtle border border-line transition-colors"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-base font-semibold text-ink">{item.title}</div>
                        {item.distanceMeters !== undefined && (
                          <span className="font-mono text-xs px-2 py-0.5 rounded-md bg-surface border border-line text-muted shrink-0">
                            {formatDistance(item.distanceMeters)}
                          </span>
                        )}
                      </div>
                      <div className="text-sm text-muted line-clamp-2 mt-0.5">{item.subtitle}</div>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        {item.source === 'PARADERO' && (
                          <span className="text-xs px-2 py-0.5 rounded-md bg-brand text-white font-semibold">
                            Paradero oficial
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 font-mono text-xs px-2 py-0.5 rounded-md bg-surface border border-line text-brand font-medium">
                          <MapPin className="w-3.5 h-3.5" />
                          {formatShortPlusCode(item.plusCode, activeProvince.name)}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Tarjeta de Punto Seleccionado en el Mapa */}
            {selectedPoint && (
              <div className="p-4 rounded-2xl bg-subtle/50 border border-line space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-base font-bold text-ink">{selectedPoint.title}</div>
                    {selectedPoint.subtitle && (
                      <div className="text-sm text-muted mt-0.5">{selectedPoint.subtitle}</div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedPoint(null)}
                    className="w-9 h-9 rounded-lg flex items-center justify-center text-muted hover:text-ink hover:bg-surface"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Plus Code + Coordenadas */}
                <div className="p-3 rounded-xl bg-surface border border-line flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-medium text-muted">Plus Code oficial</div>
                    <div className="font-mono text-base font-semibold text-ink mt-0.5">
                      {selectedPoint.plusCode}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyPlusCode(selectedPoint.plusCode)}
                    className="h-10 px-3 rounded-lg border border-line bg-subtle hover:bg-canvas text-sm font-semibold text-ink flex items-center gap-1.5"
                  >
                    {copiedCode ? <Check className="w-4 h-4 text-brand" /> : <Copy className="w-4 h-4" />}
                    <span>{copiedCode ? 'Copiado' : 'Copiar'}</span>
                  </button>
                </div>

                <div className="flex items-center justify-between text-sm text-muted font-mono">
                  <span>Lat: {selectedPoint.lat.toFixed(5)}</span>
                  <span>Lng: {selectedPoint.lng.toFixed(5)}</span>
                </div>

                <div className="space-y-2">
                  <input
                    type="text"
                    maxLength={60}
                    value={pinLabelDraft}
                    onChange={(e) => setPinLabelDraft(e.target.value)}
                    placeholder={`Nombre del pin (ej. ${selectedPoint.title.slice(0, 24)})`}
                    className="w-full h-10 px-3 rounded-xl bg-surface border border-line text-sm text-ink"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const lbl = pinLabelDraft.trim() || selectedPoint.title;
                        addSavedPin({
                          lat: selectedPoint.lat,
                          lng: selectedPoint.lng,
                          label: lbl,
                          kind: 'PERMANENT',
                          provinceUbigeo: selectedPoint.provinceUbigeo,
                        });
                        setPinLabelDraft('');
                        toast.success('Lugar guardado', `"${lbl}" quedó fijado en tu mapa.`);
                      }}
                      className="h-10 rounded-xl bg-ink text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                    >
                      <MapPin className="w-3.5 h-3.5" />
                      Guardar fijo
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const lbl = pinLabelDraft.trim() || selectedPoint.title;
                        addSavedPin({
                          lat: selectedPoint.lat,
                          lng: selectedPoint.lng,
                          label: lbl,
                          kind: 'TEMPORARY',
                          provinceUbigeo: selectedPoint.provinceUbigeo,
                          durationMinutes: 120,
                        });
                        setPinLabelDraft('');
                        toast.success('Pin temporal (2h)', `"${lbl}" marcado para recojo o guía.`);
                      }}
                      className="h-10 rounded-xl bg-amberway text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                    >
                      <Clock className="w-3.5 h-3.5" />
                      Pin temporal (2h)
                    </button>
                  </div>
                  {!isDriverRole && (
                    <button
                      type="button"
                      onClick={() => {
                        const originText = `${pinLabelDraft.trim() || selectedPoint.title} (${selectedPoint.plusCode})`;
                        setRideInitialOrigin(originText);
                        setRideTargetDriver(null);
                        setActiveRidesOpen(true);
                      }}
                      className="w-full h-10 rounded-xl bg-brand hover:bg-brand-hover text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                    >
                      <Navigation className="w-3.5 h-3.5" />
                      Pedir recojo en este punto
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    saveParkingSpot(selectedPoint.lat, selectedPoint.lng, `Estacionado en ${selectedPoint.provinceName}`);
                  }}
                  className="w-full h-10 rounded-xl bg-surface hover:bg-canvas border border-line text-xs font-semibold text-ink flex items-center justify-center gap-2 transition-colors"
                >
                  <ParkingSquare className="w-4 h-4 text-amberway" />
                  Guardar como estacionamiento
                </button>
              </div>
            )}

            {/* Mis lugares marcados (Pines permanentes y temporales) */}
            {savedPins.length > 0 && (
              <div className="space-y-2">
                <div className="text-sm font-semibold text-ink">
                  Mis lugares marcados ({savedPins.length})
                </div>
                <div className="space-y-1.5">
                  {savedPins.map((pin) => (
                    <div
                      key={pin.id}
                      className="px-3 py-2.5 rounded-xl bg-surface border border-line flex items-center justify-between gap-2"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setFlyToTarget({ lat: pin.lat, lng: pin.lng, zoom: 16.5, ts: Date.now() });
                          setSelectedPoint({
                            lat: pin.lat,
                            lng: pin.lng,
                            title: pin.label,
                            subtitle: pin.kind === 'TEMPORARY' ? 'Pin temporal (2h)' : 'Lugar fijo guardado',
                            plusCode: pin.plusCode,
                            provinceUbigeo: pin.provinceUbigeo,
                            provinceName: activeProvince.name,
                          });
                          setMobileSheetOpen(false);
                        }}
                        className="text-left min-w-0 flex-1"
                      >
                        <div className="text-xs font-bold text-ink truncate">
                          {pin.kind === 'TEMPORARY' ? '⏱ ' : '★ '}
                          {pin.label}
                        </div>
                        <div className="text-[11px] text-muted font-mono">{pin.plusCode}</div>
                      </button>
                      <button
                        type="button"
                        onClick={() => removeSavedPin(pin.id)}
                        aria-label="Eliminar pin"
                        className="w-8 h-8 rounded-lg hover:bg-subtle flex items-center justify-center text-muted hover:text-red-600 shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Provincias vecinas (precarga inteligente) */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-ink">Provincias vecinas</span>
                <button
                  type="button"
                  onClick={() => setProvinceModalOpen(true)}
                  className="text-sm font-semibold text-brand hover:underline"
                >
                  Ver las 196 →
                </button>
              </div>
              <div className="grid grid-cols-1 gap-2">
                {nearbyProvinces.map((np) => (
                  <button
                    key={np.ubigeo}
                    type="button"
                    onClick={() => setActiveProvince(np, { lat: np.center[1], lng: np.center[0] }, 'simulated')}
                    className="w-full px-4 py-3 rounded-xl bg-surface hover:bg-subtle border border-line flex items-center justify-between transition-colors"
                  >
                    <div className="text-left">
                      <div className="text-sm font-semibold text-ink">{np.name}</div>
                      <div className="text-[13px] text-muted">{np.department}</div>
                    </div>
                    <span className="font-mono text-xs px-2.5 py-1 rounded-md bg-subtle text-muted">
                      {np.ubigeo}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        {activeTab === 'tools' && (
          <div className="space-y-5">
            {/* Medición de distancias y áreas */}
            <div className="space-y-3">
              <h3 className="text-base font-bold text-ink">Medir en el mapa</h3>
              <p className="text-sm text-muted">
                Activa una herramienta y toca varios puntos directamente sobre el mapa.
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setToolMode(toolMode === 'measure_distance' ? 'explore' : 'measure_distance');
                    setMobileSheetOpen(false);
                  }}
                  className={`h-12 px-3 rounded-xl border text-sm font-semibold flex items-center justify-center gap-2 transition-colors ${
                    toolMode === 'measure_distance'
                      ? 'bg-amberway text-white border-amberway'
                      : 'bg-surface text-ink border-line hover:bg-subtle'
                  }`}
                >
                  <Ruler className="w-4 h-4" />
                  Distancia
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setToolMode(toolMode === 'measure_area' ? 'explore' : 'measure_area');
                    setMobileSheetOpen(false);
                  }}
                  className={`h-12 px-3 rounded-xl border text-sm font-semibold flex items-center justify-center gap-2 transition-colors ${
                    toolMode === 'measure_area'
                      ? 'bg-amberway text-white border-amberway'
                      : 'bg-surface text-ink border-line hover:bg-subtle'
                  }`}
                >
                  <Shapes className="w-4 h-4" />
                  Área / Terreno
                </button>
              </div>

              {measurePoints.length > 0 && (
                <div className="p-4 rounded-xl bg-amberway/10 border border-amberway/30 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-ink">
                      {measurePoints.length} puntos marcados
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={undoMeasurePoint}
                        className="h-9 px-2.5 rounded-lg bg-surface border border-line text-sm font-medium text-ink flex items-center gap-1"
                      >
                        <Undo2 className="w-4 h-4" />
                        Deshacer
                      </button>
                      <button
                        type="button"
                        onClick={clearMeasurePoints}
                        className="h-9 px-2.5 rounded-lg bg-surface border border-line text-sm font-medium text-red-600 flex items-center gap-1"
                      >
                        <Trash2 className="w-4 h-4" />
                        Limpiar
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="p-3 rounded-lg bg-surface border border-line">
                      <div className="text-xs text-muted">Longitud total</div>
                      <div className="font-mono text-lg font-bold text-ink mt-0.5">
                        {formatDistance(measuredDistance)}
                      </div>
                      <div className="text-xs text-muted mt-0.5">
                        ~{estimateMinutes(measuredDistance, 'pie')} min a pie
                      </div>
                    </div>
                    {toolMode === 'measure_area' && measurePoints.length >= 3 && (
                      <div className="p-3 rounded-lg bg-surface border border-line">
                        <div className="text-xs text-muted">Superficie</div>
                        <div className="font-mono text-lg font-bold text-ink mt-0.5">
                          {formatArea(measuredArea)}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Estilo de mapa (Calles / Noche / Satélite / Híbrido) */}
            <div className="space-y-2.5">
              <h3 className="text-base font-bold text-ink">Vista del mapa</h3>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'day', label: 'Calles Día' },
                    { id: 'night', label: 'Calles Noche' },
                    { id: 'satellite', label: 'Satélite' },
                    { id: 'hybrid', label: 'Híbrido' },
                  ] as const
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setThemeMode(mode.id)}
                    className={`h-11 px-3 rounded-xl border text-sm font-semibold transition-colors ${
                      themeMode === mode.id
                        ? 'bg-brand text-white border-brand'
                        : 'bg-surface text-ink border-line hover:bg-subtle'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Capas visibles */}
            <div className="space-y-2.5">
              <h3 className="text-base font-bold text-ink flex items-center gap-2">
                <Layers className="w-4 h-4 text-brand" />
                Capas del mapa
              </h3>
              {[
                { key: 'boundary' as const, label: 'Límite operativo de provincia', checked: showProvinceBoundary },
                { key: 'stops' as const, label: 'Paraderos y zonas seguras', checked: showStopsLayer },
                { key: 'vehicles' as const, label: 'Unidades en circulación', checked: showVehiclesLayer },
              ].map((layer) => (
                <label
                  key={layer.key}
                  className="flex items-center justify-between px-4 py-3.5 rounded-xl bg-surface border border-line cursor-pointer hover:bg-subtle/50"
                >
                  <span className="text-sm font-medium text-ink">{layer.label}</span>
                  <input
                    type="checkbox"
                    checked={layer.checked}
                    onChange={() => toggleLayer(layer.key)}
                    className="w-5 h-5 accent-[#0D7A5F] rounded"
                  />
                </label>
              ))}
            </div>

            {/* Estacionamiento guardado */}
            <div className="space-y-2.5">
              <h3 className="text-base font-bold text-ink">Estacionamiento guardado</h3>
              {parkingSpot ? (
                <div className="p-4 rounded-xl bg-surface border border-line space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-ink">{parkingSpot.note}</span>
                    <button
                      type="button"
                      onClick={clearParkingSpot}
                      className="text-sm text-red-600 font-medium hover:underline"
                    >
                      Borrar
                    </button>
                  </div>
                  <div className="font-mono text-sm text-muted">{parkingSpot.plusCode}</div>
                  <button
                    type="button"
                    onClick={() => {
                      setFlyToTarget({ lat: parkingSpot.lat, lng: parkingSpot.lng, zoom: 17, ts: Date.now() });
                      setMobileSheetOpen(false);
                    }}
                    className="w-full h-11 rounded-xl bg-brand text-white text-sm font-semibold"
                  >
                    Ubicar mi vehículo
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    const target = userGps || { lat: activeProvince.center[1], lng: activeProvince.center[0] };
                    saveParkingSpot(target.lat, target.lng, `Estacionado en ${activeProvince.name}`);
                  }}
                  className="w-full h-12 rounded-xl bg-surface hover:bg-subtle border border-line text-sm font-semibold text-ink flex items-center justify-center gap-2"
                >
                  <ParkingSquare className="w-4 h-4 text-amberway" />
                  Guardar ubicación actual
                </button>
              )}
            </div>

            {/* Importación My Maps (CSV) */}
            <div className="space-y-2.5">
              <h3 className="text-base font-bold text-ink">Mis capas personalizadas (CSV)</h3>
              <p className="text-sm text-muted">
                Importa un archivo CSV con columnas <span className="font-mono">nombre,lat,lng</span> para ver tus propios puntos en el mapa.
              </p>
              <input
                ref={csvInputRef}
                type="file"
                accept=".csv,text/csv"
                onChange={handleCsvUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => csvInputRef.current?.click()}
                className="w-full h-12 rounded-xl bg-surface hover:bg-subtle border border-dashed border-line text-sm font-semibold text-ink flex items-center justify-center gap-2"
              >
                <Upload className="w-4 h-4 text-brand" />
                Importar archivo CSV
              </button>

              {customLayers.map((cl) => (
                <div
                  key={cl.id}
                  className="px-4 py-3 rounded-xl bg-surface border border-line flex items-center justify-between gap-2"
                >
                  <label className="flex items-center gap-3 cursor-pointer min-w-0">
                    <input
                      type="checkbox"
                      checked={cl.visible}
                      onChange={() => toggleCustomLayer(cl.id)}
                      className="w-4 h-4 accent-[#0D7A5F]"
                    />
                    <span
                      className="w-3 h-3 rounded-full shrink-0"
                      style={{ backgroundColor: cl.color }}
                    />
                    <span className="text-sm font-medium text-ink truncate">
                      {cl.name} ({cl.points.length})
                    </span>
                  </label>
                  <button
                    type="button"
                    onClick={() => removeCustomLayer(cl.id)}
                    className="w-9 h-9 rounded-lg flex items-center justify-center text-muted hover:text-red-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'mobility' && (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-subtle/60 border border-line">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                  <span
                    className={`w-2.5 h-2.5 rounded-full ${
                      realtimeConnected ? 'bg-brand' : 'bg-muted'
                    }`}
                  />
                  <span>{activeProvince.name} · {realtimeConnected ? 'En vivo' : 'Conectando…'}</span>
                </div>
                <span className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-surface border border-line text-brand">
                  {isGuest ? 'Invitado' : activeRole.replace(/_/g, ' ')}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 mt-3">
                <div className="p-2.5 rounded-xl bg-surface border border-line">
                  <div className="text-xs text-muted">En vivo</div>
                  <div className="text-xl font-bold text-brand mt-0.5">{liveUsers.length}</div>
                </div>
                <div className="p-2.5 rounded-xl bg-surface border border-line">
                  <div className="text-xs text-muted">Paraderos</div>
                  <div className="text-xl font-bold text-ink mt-0.5">{stops.length}</div>
                </div>
                <div className="p-2.5 rounded-xl bg-surface border border-line">
                  <div className="text-xs text-muted">Reportes</div>
                  <div className="text-xl font-bold text-amberway mt-0.5">{liveReports.length}</div>
                </div>
              </div>
            </div>

            {/* Acción principal en tiempo real según el rol */}
            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                onClick={toggleLiveBroadcast}
                className={`w-full h-12 px-4 rounded-xl border text-sm font-bold flex items-center justify-between transition-colors ${
                  isBroadcastingLive
                    ? 'bg-red-600 text-white border-red-600'
                    : isDriverRole
                    ? 'bg-brand text-white border-brand hover:bg-brand-hover'
                    : 'bg-amberway text-white border-amberway hover:opacity-95'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  {isDriverRole ? <Radio className="w-4 h-4" /> : <Hand className="w-4 h-4" />}
                  {isBroadcastingLive
                    ? 'Detener transmisión en vivo'
                    : isDriverRole
                    ? 'Transmitir mi unidad en vivo'
                    : 'Estoy esperando aquí (avisar a choferes)'}
                </span>
                <span className="text-xs font-mono uppercase">
                  {isBroadcastingLive ? 'ON' : 'OFF'}
                </span>
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setShowReportPicker(!showReportPicker)}
                  className="h-11 px-3 rounded-xl bg-surface hover:bg-subtle border border-line text-sm font-semibold text-ink flex items-center justify-center gap-2"
                >
                  <AlertTriangle className="w-4 h-4 text-amberway" />
                  Reportar vía
                </button>
                <button
                  type="button"
                  onClick={handleShareSafeTrip}
                  className="h-11 px-3 rounded-xl bg-surface hover:bg-subtle border border-line text-sm font-semibold text-ink flex items-center justify-center gap-2"
                >
                  <Share2 className="w-4 h-4 text-brand" />
                  Viaje Seguro
                </button>
              </div>
            </div>

            {showReportPicker && (
              <div className="p-3.5 rounded-xl bg-surface border border-amberway/40 space-y-2.5">
                <div className="text-xs font-bold text-ink">
                  Publicar alerta en vivo en {activeProvince.name} (expira en 45 min):
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'TRAFICO', label: 'Tráfico lento' },
                      { id: 'ACCIDENTE', label: 'Accidente' },
                      { id: 'OBRA', label: 'Obra vial' },
                      { id: 'CIERRE', label: 'Vía cerrada' },
                      { id: 'POLICIA', label: 'Control / Policía' },
                      { id: 'PARADERO_LLENO', label: 'Paradero lleno' },
                    ] as const
                  ).map((rep) => (
                    <button
                      key={rep.id}
                      type="button"
                      onClick={() => handleQuickReport(rep.id)}
                      className="h-10 px-3 rounded-lg bg-subtle hover:bg-amberway/15 border border-line text-xs font-semibold text-ink"
                    >
                      {rep.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {stopFeedback && (
              <div className="p-3.5 rounded-xl bg-brand/10 border border-brand/30 text-brand text-sm font-medium">
                {stopFeedback}
              </div>
            )}

            {/* Herramienta exclusiva de Administrador / Despachador: Demarcar Paraderos */}
            {isAdminOrDispatcher && (
              <div className="p-4 rounded-2xl bg-surface border border-brand/40 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold text-ink">Demarcar paradero oficial</div>
                    <div className="text-xs text-muted">
                      Usa el punto que tocaste en el mapa o tu GPS actual
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowDemarcateForm(!showDemarcateForm)}
                    className="h-9 px-3 rounded-lg bg-brand text-white text-xs font-semibold shrink-0"
                  >
                    {showDemarcateForm ? 'Cerrar' : '+ Nuevo'}
                  </button>
                </div>

                {showDemarcateForm && (
                  <form onSubmit={handleDemarcateStop} className="space-y-3 pt-2 border-t border-line">
                    <input
                      type="text"
                      required
                      value={newStopName}
                      onChange={(e) => setNewStopName(e.target.value)}
                      placeholder="Nombre del paradero (ej. Base Comité 1 - UNAB)"
                      className="w-full h-11 px-3.5 rounded-xl bg-subtle/60 border border-line text-sm text-ink"
                    />
                    <select
                      value={newStopType}
                      onChange={(e) => setNewStopType(e.target.value as any)}
                      className="w-full h-11 px-3.5 rounded-xl bg-subtle/60 border border-line text-sm text-ink"
                    >
                      <option value="BASE">Paradero Base (Empresa / Comité)</option>
                      <option value="ZONA_TRANQUILA">Punto de Parada en Zona Segura</option>
                      <option value="HABITUAL">Paradero Habitual</option>
                    </select>
                    <input
                      type="text"
                      value={newStopRef}
                      onChange={(e) => setNewStopRef(e.target.value)}
                      placeholder="Referencia (ej. Frente a puerta principal)"
                      className="w-full h-11 px-3.5 rounded-xl bg-subtle/60 border border-line text-sm text-ink"
                    />
                    <div className="text-xs text-muted font-mono">
                      Ubicación: {(selectedPoint?.lat ?? userGps?.lat ?? activeProvince.center[1]).toFixed(5)},{' '}
                      {(selectedPoint?.lng ?? userGps?.lng ?? activeProvince.center[0]).toFixed(5)}
                    </div>
                    <button
                      type="submit"
                      disabled={savingStop}
                      className="w-full h-11 rounded-xl bg-brand hover:bg-brand-hover text-white text-sm font-semibold disabled:opacity-60"
                    >
                      {savingStop ? 'Guardando paradero…' : 'Guardar paradero en la provincia'}
                    </button>
                  </form>
                )}
              </div>
            )}

            {/* Paraderos Cerca de Mí en la provincia activa */}
            <div className="space-y-2">
              <div className="text-sm font-semibold text-ink">
                Paraderos en {activeProvince.name}
              </div>
              {stops.length === 0 ? (
                <div className="p-4 rounded-xl bg-surface border border-line text-sm text-muted">
                  Aún no hay paraderos demarcados en {activeProvince.name}. Los administradores de comités y despachadores pueden marcarlos directamente en el mapa.
                </div>
              ) : (
                <div className="space-y-2">
                  {stops.slice(0, 6).map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        setFlyToTarget({ lat: s.latitude, lng: s.longitude, zoom: 16.5, ts: Date.now() });
                        setSelectedStopId(s.id);
                        setMobileSheetOpen(false);
                      }}
                      className="w-full text-left px-4 py-3 rounded-xl bg-surface hover:bg-subtle border border-line flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-ink truncate">{s.name}</div>
                        <div className="text-xs text-muted truncate">
                          {s.address_reference || s.type}
                        </div>
                      </div>
                      <MapPin className="w-4 h-4 text-brand shrink-0" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Acciones delimitadas por rol */}
            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  if (isGuest) {
                    setAuthModalOpen(true);
                  } else {
                    setRideTargetDriver(null);
                    setPendingRidesCount(0);
                    setActiveRidesOpen(true);
                  }
                }}
                className="w-full h-12 px-4 rounded-xl bg-brand hover:bg-brand-hover text-white text-sm font-semibold flex items-center justify-between transition-colors"
              >
                <span className="flex items-center gap-2.5">
                  <Navigation className="w-4 h-4" />
                  {isDriverRole ? 'Bandeja de solicitudes y reservas' : 'Reservar asiento o pedir carrera'}
                  {pendingRidesCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-white text-brand text-xs font-bold">
                      {pendingRidesCount}
                    </span>
                  )}
                </span>
                <ChevronRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setCommunityGroupsOpen(true)}
                className="w-full h-12 px-4 rounded-xl bg-surface hover:bg-subtle border border-line text-ink text-sm font-semibold flex items-center justify-between transition-colors"
              >
                <span className="flex items-center gap-2.5">
                  <Building2 className="w-4 h-4 text-brand" />
                  Grupos comunitarios y empresas
                </span>
                <ChevronRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => {
                  if (isGuest) {
                    setAuthModalOpen(true);
                  } else {
                    setUnreadMessagesCount(0);
                    setGroupChatOpen(true);
                  }
                }}
                className="w-full h-12 px-4 rounded-xl bg-surface hover:bg-subtle border border-line text-ink text-sm font-semibold flex items-center justify-between transition-colors"
              >
                <span className="flex items-center gap-2.5">
                  <MessageSquare className="w-4 h-4 text-brand" />
                  Chat comunitario y mensajes
                  {unreadMessagesCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-brand text-white text-xs font-bold">
                      {unreadMessagesCount}
                    </span>
                  )}
                </span>
                <ChevronRight className="w-4 h-4" />
              </button>

              {(isDriverRole || isAdminOrDispatcher) && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      if (!myOwnVehicle) {
                        toast.warning(
                          'Sin vehículo configurado',
                          'Primero construye tu gemelo digital para abrir tu cabina en vivo.'
                        );
                        setVehicleDesignerOpen(true);
                        return;
                      }
                      setDriverCockpitOpen(true);
                    }}
                    className="w-full h-12 px-4 rounded-xl bg-surface hover:bg-subtle border border-line text-ink text-sm font-semibold flex items-center justify-between transition-colors"
                  >
                    <span className="flex items-center gap-2.5">
                      <Car className="w-4 h-4 text-amberway" />
                      Cabina en vivo del conductor
                    </span>
                    <ChevronRight className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setVehicleDesignerOpen(true)}
                    className="w-full h-12 px-4 rounded-xl bg-surface hover:bg-subtle border border-line text-ink text-sm font-semibold flex items-center justify-between transition-colors"
                  >
                    <span className="flex items-center gap-2.5">
                      <Plus className="w-4 h-4 text-brand" />
                      {myOwnVehicle ? `Editar mi vehículo (${myOwnVehicle.plate})` : 'Construir mi vehículo digital'}
                    </span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </>
              )}

              {activeRole === 'ADMIN_EMPRESA' && (
                <button
                  type="button"
                  onClick={() => setAdminEnterpriseOpen(true)}
                  className="w-full h-12 px-4 rounded-xl bg-surface hover:bg-subtle border border-brand/40 text-ink text-sm font-semibold flex items-center justify-between transition-colors"
                >
                  <span className="flex items-center gap-2.5">
                    <Building2 className="w-4 h-4 text-brand" />
                    Empresa: Códigos y Despachadores TBAC
                  </span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        )}

        {activeTab === 'chronology' && (
          <div className="space-y-5">
            <div className="space-y-2">
              <h3 className="text-base font-bold text-ink">Recorrido multi-provincia de hoy</h3>
              <p className="text-sm text-muted">
                Tu cuenta nunca queda encerrada en una sola provincia. Cada cambio territorial queda registrado con su código UBIGEO.
              </p>
            </div>

            {/* Simulador rápido de viaje interprovincial */}
            <div className="p-4 rounded-2xl bg-subtle/60 border border-line space-y-2.5">
              <div className="text-sm font-semibold text-ink">
                Probar cruce entre provincias
              </div>
              <div className="grid grid-cols-2 gap-2">
                {quickRouteProvinces.map((p) => {
                  const isCurrent = p.ubigeo === activeProvince.ubigeo;
                  return (
                    <button
                      key={p.ubigeo}
                      type="button"
                      onClick={() =>
                        setActiveProvince(p, { lat: p.center[1], lng: p.center[0] }, 'simulated')
                      }
                      className={`h-11 px-3 rounded-xl border text-sm font-semibold transition-colors flex items-center justify-between ${
                        isCurrent
                          ? 'bg-brand text-white border-brand'
                          : 'bg-surface text-ink border-line hover:bg-canvas'
                      }`}
                    >
                      <span className="truncate">{p.name}</span>
                      <span className={`font-mono text-xs ${isCurrent ? 'text-white/80' : 'text-muted'}`}>
                        {p.ubigeo}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Línea de tiempo del día */}
            <div className="space-y-2.5">
              <div className="text-sm font-semibold text-ink">
                Bitácora de hoy ({provinceHistory.length})
              </div>
              <div className="space-y-2">
                {[...provinceHistory].reverse().map((entry, idx) => (
                  <div
                    key={`${entry.ubigeo}-${entry.enteredAt}-${idx}`}
                    className="p-3.5 rounded-xl bg-surface border border-line flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="text-sm font-bold text-ink">{entry.name}</div>
                      <div className="text-[13px] text-muted">
                        {entry.department} ·{' '}
                        {new Date(entry.enteredAt).toLocaleTimeString('es-PE', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </div>
                    </div>
                    <span className="font-mono text-xs px-2.5 py-1 rounded-md bg-subtle text-muted">
                      {entry.ubigeo}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="relative w-full h-[100dvh] overflow-hidden bg-canvas text-ink">
      {/* 1. MOTOR CARTOGRÁFICO WEBGL A PANTALLA COMPLETA */}
      <div className="absolute inset-0 z-0">
        <PeruMapEngine
          vehicles={vehicles}
          stops={stops}
          liveUsers={liveUsers}
          liveReports={liveReports}
          flyToTarget={flyToTarget}
          onSelectLiveUser={(lu) => setSelectedLiveUser(lu)}
          onSelectStop={(stop) => {
            setSelectedStopId(stop.id);
          }}
          onSelectVehicle={(v) => {
            setSelectedPoint({
              lat: v.latitude,
              lng: v.longitude,
              title: `${v.brand_model || 'Unidad'} · ${v.plate}`,
              subtitle: `Conductor: ${v.driver_name || 'Activo'} · Estado: ${v.status}`,
              plusCode: encodePlusCode(v.latitude, v.longitude),
              provinceUbigeo: activeProvince.ubigeo,
              provinceName: activeProvince.name,
            });
          }}
        />
      </div>

      {/* 2. BANNER DE TRANSICIÓN AUTOMÁTICA MULTI-PROVINCIA */}
      {provinceBannerMessage && (
        <div className="fixed top-20 lg:top-5 left-1/2 -translate-x-1/2 z-30 max-w-md w-[calc(100%-2rem)]">
          <div className="px-4 py-3 rounded-xl bg-ink text-white shadow-xl flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-sm font-medium">
              <Compass className="w-5 h-5 text-brand-dark shrink-0" />
              <span>{provinceBannerMessage}</span>
            </div>
            <button
              type="button"
              onClick={clearProvinceBanner}
              className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/10 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* 3. BARRA SUPERIOR MÓVIL / TABLET (< 1024px) CON GESTO PULL-TO-REFRESH */}
      {pullOffset > 12 && (
        <div
          className="lg:hidden fixed top-16 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-full bg-surface border border-line shadow-lg flex items-center gap-2 text-xs font-semibold text-brand"
        >
          <RefreshCw className={`w-4 h-4 ${pullOffset > 60 ? 'animate-spin' : ''}`} />
          <span>{pullOffset > 60 ? 'Suelta para recargar…' : 'Desliza hacia abajo para recargar'}</span>
        </div>
      )}

      <header
        onTouchStart={(e) => setPullStartY(e.touches[0].clientY)}
        onTouchMove={(e) => {
          if (pullStartY === null) return;
          const delta = e.touches[0].clientY - pullStartY;
          if (delta > 0) setPullOffset(Math.min(100, delta));
        }}
        onTouchEnd={() => {
          if (pullOffset > 60) {
            window.location.reload();
          }
          setPullStartY(null);
          setPullOffset(0);
        }}
        className="lg:hidden fixed top-3 inset-x-3 z-20 flex items-center gap-2"
      >
        <button
          type="button"
          onClick={() => setProvinceModalOpen(true)}
          className="h-12 px-3.5 rounded-xl bg-surface border border-line shadow-md flex items-center gap-2.5 min-w-0 flex-1 text-left"
        >
          <span className="w-8 h-8 rounded-lg bg-brand text-white font-bold text-sm flex items-center justify-center shrink-0">
            R
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-bold text-ink truncate leading-tight">
              {activeProvince.name}
            </div>
            <div className="text-xs text-muted truncate">
              {activeProvince.department} · UBIGEO {activeProvince.ubigeo}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={handleLocateMe}
          aria-label="Mi ubicación GPS"
          className="w-12 h-12 rounded-xl bg-surface border border-line shadow-md flex items-center justify-center text-ink shrink-0"
        >
          <Crosshair className="w-5 h-5 text-brand" />
        </button>

        <button
          type="button"
          onClick={() => (isGuest ? setAuthModalOpen(true) : setProfileModalOpen(true))}
          aria-label="Cuenta"
          className="w-12 h-12 rounded-xl bg-surface border border-line shadow-md flex items-center justify-center text-ink shrink-0"
        >
          <User className="w-5 h-5" />
        </button>
      </header>

      {/* 4. PANEL LATERAL FLOTANTE EN ESCRITORIO (>= 1024px) */}
      <aside
        className={`hidden lg:flex fixed top-4 left-4 bottom-4 z-20 transition-all duration-200 ${
          desktopPanelOpen ? 'w-[400px]' : 'w-0 pointer-events-none'
        }`}
      >
        {desktopPanelOpen && (
          <div className="w-full h-full bg-surface border border-line rounded-2xl shadow-xl flex flex-col overflow-hidden">
            {/* Cabecera de marca humana y clara */}
            <div className="px-5 py-4 border-b border-line flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-brand text-white font-extrabold text-lg flex items-center justify-center shrink-0">
                  R
                </div>
                <div className="min-w-0">
                  <div className="text-lg font-extrabold tracking-tight text-ink leading-none">
                    RutaLink
                  </div>
                  <button
                    type="button"
                    onClick={() => setProvinceModalOpen(true)}
                    className="mt-1 inline-flex items-center gap-1.5 text-sm font-medium text-brand hover:underline"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    <span className="truncate">
                      {activeProvince.name} ({activeProvince.ubigeo})
                    </span>
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setDesktopPanelOpen(false)}
                aria-label="Ocultar panel"
                className="w-10 h-10 rounded-xl border border-line flex items-center justify-center text-muted hover:text-ink hover:bg-subtle shrink-0"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            </div>

            {/* Contenido del panel */}
            <div className="flex-1 overflow-hidden p-5">{renderPanelContent()}</div>
          </div>
        )}
      </aside>

      {/* Botón para reabrir panel en escritorio cuando está colapsado */}
      {!desktopPanelOpen && (
        <button
          type="button"
          onClick={() => setDesktopPanelOpen(true)}
          className="hidden lg:flex fixed top-4 left-4 z-20 h-12 px-4 rounded-xl bg-surface border border-line shadow-lg items-center gap-2.5 text-sm font-bold text-ink hover:bg-subtle"
        >
          <span className="w-7 h-7 rounded-lg bg-brand text-white flex items-center justify-center text-xs font-extrabold">
            R
          </span>
          <span>{activeProvince.name}</span>
          <ChevronRight className="w-4 h-4 text-muted" />
        </button>
      )}

      {/* 5. CONTROLES FLOTANTES SUPERIOR DERECHA (ESCRITORIO) */}
      <div className="hidden lg:flex fixed top-4 right-4 z-20 items-center gap-2">
        <button
          type="button"
          onClick={handleLocateMe}
          className="h-11 px-4 rounded-xl bg-surface border border-line shadow-md text-sm font-semibold text-ink hover:bg-subtle flex items-center gap-2"
        >
          <Crosshair className="w-4 h-4 text-brand" />
          Mi GPS
        </button>

        <button
          type="button"
          onClick={() => setThemeMode(themeMode === 'day' ? 'night' : 'day')}
          className="h-11 w-11 rounded-xl bg-surface border border-line shadow-md flex items-center justify-center text-ink hover:bg-subtle"
          aria-label="Cambiar tema día o noche"
          title={themeMode === 'day' ? 'Modo noche' : 'Modo día'}
        >
          {themeMode === 'day' ? <Moon className="w-5 h-5" /> : <Sun className="w-5 h-5 text-amberway" />}
        </button>

        <button
          type="button"
          onClick={() => (isGuest ? setAuthModalOpen(true) : setProfileModalOpen(true))}
          className="h-11 px-4 rounded-xl bg-surface border border-line shadow-md text-sm font-semibold text-ink hover:bg-subtle flex items-center gap-2"
        >
          <User className="w-4 h-4 text-brand" />
          <span>{isGuest ? 'Ingresar' : profile?.full_name?.split(' ')[0] || 'Mi cuenta'}</span>
        </button>
      </div>

      {/* 6. INDICADOR ACTIVO DE MODO MEDICIÓN (FLOTANTE) */}
      {toolMode !== 'explore' && (
        <div className="fixed bottom-24 lg:bottom-6 left-1/2 -translate-x-1/2 z-20">
          <div className="px-4 py-2.5 rounded-xl bg-surface border-2 border-amberway shadow-xl flex items-center gap-3">
            <span className="text-sm font-bold text-ink">
              {toolMode === 'measure_distance' ? 'Midiendo distancia' : 'Midiendo área'}:{' '}
              <span className="font-mono text-amberway">
                {toolMode === 'measure_area' && measurePoints.length >= 3
                  ? formatArea(measuredArea)
                  : formatDistance(measuredDistance)}
              </span>
            </span>
            <button
              type="button"
              onClick={() => setToolMode('explore')}
              className="h-9 px-3 rounded-lg bg-ink text-white text-sm font-semibold"
            >
              Listo
            </button>
          </div>
        </div>
      )}

      {/* 7. SHEET DESLIZABLE MÓVIL / TABLET (< 1024px) */}
      {mobileSheetOpen && (
        <div
          className="lg:hidden fixed inset-0 z-30 bg-black/40 flex flex-col justify-end"
          onClick={() => setMobileSheetOpen(false)}
        >
          <div
            className="w-full h-[78dvh] bg-surface rounded-t-2xl border-t border-line shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-line flex items-center justify-between shrink-0">
              <div className="text-base font-bold text-ink">
                {activeProvince.name} · UBIGEO {activeProvince.ubigeo}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setThemeMode(themeMode === 'day' ? 'night' : 'day')}
                  className="w-10 h-10 rounded-xl border border-line flex items-center justify-center text-ink"
                >
                  {themeMode === 'day' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4 text-amberway" />}
                </button>
                <button
                  type="button"
                  onClick={() => setMobileSheetOpen(false)}
                  className="w-10 h-10 rounded-xl border border-line flex items-center justify-center text-muted"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-hidden p-4">{renderPanelContent()}</div>
          </div>
        </div>
      )}

      {/* 8. DOCK INFERIOR MÓVIL / TABLET (< 1024px) — BOTONES GRANDES Y LEGIBLES */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-20 bg-surface border-t border-line px-2 pt-2 safe-area-bottom">
        <div className="grid grid-cols-4 gap-1 max-w-lg mx-auto">
          {(
            [
              { id: 'explore', label: 'Explorar', icon: Search },
              { id: 'tools', label: 'Mapa', icon: Ruler },
              { id: 'mobility', label: 'Movilidad', icon: Car },
              { id: 'chronology', label: 'Mi Día', icon: Clock },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = mobileSheetOpen && activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileSheetOpen(true);
                }}
                className={`h-14 rounded-xl flex flex-col items-center justify-center gap-1 transition-colors ${
                  active ? 'bg-brand/10 text-brand font-bold' : 'text-muted hover:text-ink font-medium'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-xs">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* TARJETA INTERACTIVA AL TOCAR UN AVATAR EN VIVO EN EL MAPA */}
      {selectedLiveUser && (() => {
        const liveFresh =
          liveUsers.find((u) => u.userId === selectedLiveUser.userId) || selectedLiveUser;
        const isSelf = Boolean(user?.id && liveFresh.userId === user.id);
        const isDriverAvatar = liveFresh.role === 'CONDUCTOR';
        const isFull = liveFresh.driverStatus === 'LLENO' || liveFresh.freeSeats === 0;

        return (
          <div className="fixed bottom-24 lg:bottom-6 left-1/2 -translate-x-1/2 z-30 w-[calc(100%-2rem)] max-w-md">
            <div className="p-4 rounded-2xl bg-surface border border-line shadow-2xl space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                        isDriverAvatar ? 'bg-brand' : 'bg-amberway'
                      }`}
                    />
                    <span className="text-base font-bold text-ink truncate">
                      {isSelf ? `${liveFresh.userName} (Tú)` : liveFresh.userName}
                    </span>
                    {isDriverAvatar && liveFresh.driverStatus && (
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${
                          isFull
                            ? 'bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300'
                            : 'bg-brand/10 text-brand'
                        }`}
                      >
                        {liveFresh.driverStatus.replace('_', ' ')}
                      </span>
                    )}
                  </div>
                  <div className="text-sm text-muted mt-0.5">
                    {isDriverAvatar
                      ? `${liveFresh.brandModel || 'Unidad activa'} · Placa ${liveFresh.plate || '—'}`
                      : `Pasajero en vivo · ${activeProvince.name}`}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedLiveUser(null)}
                  className="w-9 h-9 rounded-lg border border-line flex items-center justify-center text-muted hover:text-ink shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Estado de asientos y mensaje en vivo del conductor */}
              {isDriverAvatar && (
                <div className="space-y-2">
                  {liveFresh.totalSeats !== undefined && (
                    <div className="px-3.5 py-2.5 rounded-xl bg-subtle/70 border border-line flex items-center justify-between text-sm">
                      <span className="font-medium text-muted">Disponibilidad en cabina</span>
                      <span className={`font-mono font-bold ${isFull ? 'text-red-600' : 'text-brand'}`}>
                        {liveFresh.freeSeats ?? 0} / {liveFresh.totalSeats} asientos libres
                      </span>
                    </div>
                  )}
                  {liveFresh.driverMessage && (
                    <div className="px-3.5 py-2.5 rounded-xl bg-brand/5 border border-brand/25 text-sm text-ink">
                      <span className="text-xs font-bold text-brand block mb-0.5">Aviso del conductor:</span>
                      &ldquo;{liveFresh.driverMessage}&rdquo;
                    </div>
                  )}
                </div>
              )}

              {/* Acciones: si es TU propio avatar, nunca te deja contactarte ni pedirte carrera a ti mismo */}
              {isSelf ? (
                <div className="grid grid-cols-2 gap-2">
                  {isDriverRole && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedLiveUser(null);
                        setDriverCockpitOpen(true);
                      }}
                      className="h-11 px-3 rounded-xl bg-brand text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                    >
                      <Car className="w-4 h-4" />
                      Abrir mi Cabina
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedLiveUser(null);
                      toggleLiveBroadcast();
                    }}
                    className={`h-11 px-3 rounded-xl bg-red-600 text-white text-xs font-semibold flex items-center justify-center gap-1.5 ${
                      !isDriverRole ? 'col-span-2' : ''
                    }`}
                  >
                    <Radio className="w-4 h-4" />
                    Detener transmisión
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const pc = encodePlusCode(liveFresh.lat, liveFresh.lng);
                      const text = `Hola ${liveFresh.userName}, te escribo desde RutaLink Perú (${activeProvince.name}, Plus Code ${pc}).`;
                      const cleanPhone = (liveFresh.phone || '').replace(/\D/g, '');
                      const waUrl = cleanPhone
                        ? `https://wa.me/${cleanPhone.startsWith('51') ? cleanPhone : `51${cleanPhone}`}?text=${encodeURIComponent(text)}`
                        : `https://wa.me/?text=${encodeURIComponent(text)}`;
                      window.open(waUrl, '_blank', 'noopener,noreferrer');
                    }}
                    className="h-11 px-3 rounded-xl bg-brand text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    <Phone className="w-4 h-4" />
                    WhatsApp
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedLiveUser(null);
                      if (isGuest) {
                        setAuthModalOpen(true);
                      } else {
                        setDirectChatTarget({ userId: liveFresh.userId, userName: liveFresh.userName });
                        setGroupChatOpen(true);
                      }
                    }}
                    className="h-11 px-3 rounded-xl bg-subtle hover:bg-canvas border border-line text-ink text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    <MessageSquare className="w-4 h-4 text-brand" />
                    Chat interno
                  </button>
                  {isDriverAvatar && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setViewedDriverCabin(liveFresh);
                          setSelectedLiveUser(null);
                        }}
                        className="h-11 px-3 rounded-xl bg-brand/10 hover:bg-brand/20 border border-brand/40 text-brand text-xs font-bold flex items-center justify-center gap-1.5 col-span-2"
                      >
                        <Car className="w-4 h-4" />
                        Ver asientos en vivo
                      </button>
                      {!isDriverRole && (
                        <button
                          type="button"
                          disabled={isFull}
                          onClick={() => {
                            const matchedV = vehicles.find(
                              (v) => v.id === liveFresh.vehicleId || v.owner_id === liveFresh.userId
                            );
                            setSelectedLiveUser(null);
                            if (isGuest) {
                              setAuthModalOpen(true);
                            } else {
                              setRideTargetDriver({
                                driverId: liveFresh.userId,
                                driverName: liveFresh.userName,
                                vehicleId: matchedV?.id || liveFresh.vehicleId,
                                plate: matchedV?.plate || liveFresh.plate,
                                baseFare: (matchedV as any)?.base_fare ?? 3,
                                expressFare: (matchedV as any)?.express_fare ?? 8,
                              });
                              setActiveRidesOpen(true);
                            }
                          }}
                          className="h-11 px-3 rounded-xl bg-subtle hover:bg-canvas border border-line text-ink text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
                        >
                          <Navigation className="w-4 h-4 text-amberway" />
                          {isFull ? 'Unidad llena' : 'Reservar / Pactar'}
                        </button>
                      )}
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const pc = encodePlusCode(liveFresh.lat, liveFresh.lng);
                      const msg = `ALERTA SOS RutaLink · Ubicación: ${activeProvince.name} (${pc}) · Unidad/Usuario: ${liveFresh.userName} ${liveFresh.plate || ''}`;
                      const sosPhone = profile?.emergency_contact_phone?.replace(/\D/g, '') || '';
                      const url = sosPhone
                        ? `https://wa.me/${sosPhone.startsWith('51') ? sosPhone : `51${sosPhone}`}?text=${encodeURIComponent(msg)}`
                        : `https://wa.me/?text=${encodeURIComponent(msg)}`;
                      window.open(url, '_blank', 'noopener,noreferrer');
                    }}
                    className={`h-11 px-3 rounded-xl bg-red-600 text-white text-xs font-semibold flex items-center justify-center gap-1.5 ${
                      !isDriverAvatar ? 'col-span-2' : ''
                    }`}
                  >
                    <ShieldAlert className="w-4 h-4" />
                    Emergencia
                  </button>
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* 9. MODALES */}
      <ProvinceSwitcherModal
        isOpen={provinceModalOpen}
        onClose={() => setProvinceModalOpen(false)}
        activeProvince={activeProvince}
        onSelectProvince={(prov: PeruProvince) => {
          setActiveProvince(prov, { lat: prov.center[1], lng: prov.center[0] }, 'simulated');
        }}
      />

      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onDriverRegistered={() => setVehicleDesignerOpen(true)}
      />
      <AdminEnterpriseModal
        isOpen={adminEnterpriseOpen}
        onClose={() => setAdminEnterpriseOpen(false)}
      />
      <StopDetailsModal
        stopId={selectedStopId}
        onClose={() => setSelectedStopId(null)}
        onOpenDirectChat={(target) => {
          if (isGuest) {
            setAuthModalOpen(true);
          } else {
            setDirectChatTarget(target);
            setGroupChatOpen(true);
          }
        }}
      />
      <CommunityGroupsModal
        isOpen={communityGroupsOpen}
        onClose={() => setCommunityGroupsOpen(false)}
        isGuest={isGuest}
        onRequireAuth={() => {
          setCommunityGroupsOpen(false);
          setAuthModalOpen(true);
        }}
        onOpenGroupChat={() => setGroupChatOpen(true)}
        activeLiveGroupId={activeLiveGroup?.id || null}
        onActivateGroupRadar={(grp) => {
          setActiveLiveGroup(grp);
          const sock = getRealtimeSocket();
          if (grp) {
            const baseLat = userGps?.lat ?? activeProvince.center[1];
            const baseLng = userGps?.lng ?? activeProvince.center[0];
            sock?.emit('join_group', grp.id);
            sock?.emit('user_start_broadcast', {
              userName: profile?.full_name || 'Pasajero',
              role: isDriverRole ? 'CONDUCTOR' : 'PASAJERO',
              ubigeo: activeProvince.ubigeo,
              lat: baseLat,
              lng: baseLng,
              phone: profile?.phone || undefined,
              groupId: grp.id,
              groupName: grp.name,
            });
            setIsBroadcastingLive(true);
            toast.success('Radar de grupo activo', `Todos en "${grp.name}" ven tu avatar en vivo en el mapa.`);
          } else {
            sock?.emit('user_stop_broadcast');
            setIsBroadcastingLive(false);
            toast.info('Radar de grupo detenido', 'Dejaste de compartir tu avatar en vivo.');
          }
        }}
      />
      {viewedDriverCabin && (() => {
        const liveFreshCabin =
          liveUsers.find((u) => u.userId === viewedDriverCabin.userId) || viewedDriverCabin;
        const matchedVeh = vehicles.find(
          (v) => v.id === liveFreshCabin.vehicleId || v.owner_id === liveFreshCabin.userId
        );
        const liveSeats =
          Array.isArray(liveFreshCabin.seatLayout) && liveFreshCabin.seatLayout.length > 0
            ? liveFreshCabin.seatLayout
            : Array.isArray(matchedVeh?.seat_layout)
            ? matchedVeh.seat_layout
            : [];
        return (
          <LiveCabinViewerModal
            isOpen={true}
            onClose={() => setViewedDriverCabin(null)}
            driverName={liveFreshCabin.userName}
            plate={matchedVeh?.plate || liveFreshCabin.plate || 'Sin placa'}
            brandModel={matchedVeh?.brand_model || liveFreshCabin.brandModel || 'Unidad activa'}
            status={liveFreshCabin.driverStatus || matchedVeh?.status || 'DISPONIBLE'}
            statusNote={liveFreshCabin.driverMessage || (matchedVeh as any)?.status_note}
            vehicleType={matchedVeh?.vehicle_type || liveFreshCabin.vehicleType}
            presetId={(matchedVeh as any)?.preset_id}
            bodyColor={(matchedVeh as any)?.body_color}
            photoUrl={(matchedVeh as any)?.photo_url}
            cargoStatus={matchedVeh?.cargo_status}
            baseFare={(matchedVeh as any)?.base_fare}
            expressFare={(matchedVeh as any)?.express_fare}
            allowsPets={(matchedVeh as any)?.allows_pets}
            allowsCargo={(matchedVeh as any)?.allows_cargo}
            fareNotes={(matchedVeh as any)?.fare_notes}
            seats={liveSeats}
            onRequestRide={
              !isDriverRole
                ? () => {
                    if (isGuest) {
                      setAuthModalOpen(true);
                    } else {
                      setRideTargetDriver({
                        driverId: liveFreshCabin.userId,
                        driverName: liveFreshCabin.userName,
                        vehicleId: matchedVeh?.id || liveFreshCabin.vehicleId,
                        plate: matchedVeh?.plate || liveFreshCabin.plate,
                        baseFare: (matchedVeh as any)?.base_fare ?? 3,
                        expressFare: (matchedVeh as any)?.express_fare ?? 8,
                      });
                      setActiveRidesOpen(true);
                    }
                  }
                : undefined
            }
            onStartChat={() => {
              if (isGuest) {
                setAuthModalOpen(true);
              } else {
                setDirectChatTarget({
                  userId: liveFreshCabin.userId,
                  userName: liveFreshCabin.userName,
                });
                setGroupChatOpen(true);
              }
            }}
          />
        );
      })()}
      <ProfileModal
        isOpen={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
      />
      <DriverCockpitModal
        isOpen={driverCockpitOpen}
        onClose={() => setDriverCockpitOpen(false)}
        driverName={profile?.full_name || 'Conductor'}
        vehiclePlate={myOwnVehicle?.plate}
        vehicleModel={myOwnVehicle?.brand_model}
        vehicleType={myOwnVehicle?.vehicle_type}
        presetId={(myOwnVehicle as any)?.preset_id}
        bodyColor={(myOwnVehicle as any)?.body_color}
        photoUrl={(myOwnVehicle as any)?.photo_url}
        vehicleId={myOwnVehicle?.id}
        initialStatus={myOwnVehicle?.status}
        initialStatusNote={(myOwnVehicle as any)?.status_note}
        initialBaseFare={(myOwnVehicle as any)?.base_fare}
        initialExpressFare={(myOwnVehicle as any)?.express_fare}
        initialAllowsPets={(myOwnVehicle as any)?.allows_pets}
        initialAllowsCargo={(myOwnVehicle as any)?.allows_cargo}
        initialFareNotes={(myOwnVehicle as any)?.fare_notes}
        initialSeats={Array.isArray(myOwnVehicle?.seat_layout) ? myOwnVehicle.seat_layout : undefined}
        onFaresSaved={() => loadProvincialMobility()}
        hasRegisteredVehicle={Boolean(myOwnVehicle)}
        onOpenDesigner={() => {
          setDriverCockpitOpen(false);
          setVehicleDesignerOpen(true);
        }}
        onUpdateStatus={(status, note, cargoStatus) => {
          if (myOwnVehicle?.id) {
            getRealtimeSocket()?.emit('driver_publish_status', {
              vehicleId: myOwnVehicle.id,
              status,
              note,
              cargoStatus,
            });
            setVehicles((prev) =>
              prev.map((v) =>
                v.id === myOwnVehicle.id
                  ? ({ ...v, status: status as any, status_note: note } as any)
                  : v
              )
            );
          }
        }}
        onUpdateSeats={(layout) => {
          if (myOwnVehicle?.id) {
            getRealtimeSocket()?.emit('toggle_cabin_seat', {
              vehicleId: myOwnVehicle.id,
              seatLayout: layout,
            });
            setVehicles((prev) =>
              prev.map((v) => (v.id === myOwnVehicle.id ? { ...v, seat_layout: layout } : v))
            );
          }
        }}
      />
      <VehicleDesignerModal
        isOpen={vehicleDesignerOpen}
        onClose={() => setVehicleDesignerOpen(false)}
        onSaved={() => loadProvincialMobility()}
      />
      <GroupChatModal
        isOpen={groupChatOpen}
        onClose={() => {
          setGroupChatOpen(false);
          setDirectChatTarget(null);
        }}
        directTarget={directChatTarget}
      />
      <ActiveRidesModal
        isOpen={activeRidesOpen}
        onClose={() => {
          setActiveRidesOpen(false);
          setRideTargetDriver(null);
          setRideInitialOrigin(undefined);
        }}
        isDriver={isDriverRole || isAdminOrDispatcher}
        targetDriver={rideTargetDriver}
        initialOrigin={rideInitialOrigin}
        onOpenDirectChat={(target) => {
          setDirectChatTarget(target);
          setGroupChatOpen(true);
        }}
      />
    </div>
  );
}
