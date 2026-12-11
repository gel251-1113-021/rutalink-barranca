'use client';

import { io, Socket } from 'socket.io-client';
import { supabase } from './supabase';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://api.rutalink.app';

let socketInstance: Socket | null = null;

export interface LivePresenceItem {
  userId: string;
  userName: string;
  role: 'PASAJERO' | 'CONDUCTOR';
  ubigeo: string;
  lat: number;
  lng: number;
  heading?: number;
  driverStatus?: 'DISPONIBLE' | 'PAUSA';
  plate?: string;
  brandModel?: string;
  vehicleType?: string;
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

export async function connectRealtimeSocket(ubigeo: string): Promise<Socket> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;

  if (socketInstance) {
    socketInstance.emit('join_province', ubigeo);
    return socketInstance;
  }

  socketInstance = io(API_URL, {
    transports: ['websocket', 'polling'],
    auth: {
      token: token || undefined,
      ubigeo,
    },
    reconnection: true,
    reconnectionAttempts: 10,
    reconnectionDelay: 2000,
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
}
