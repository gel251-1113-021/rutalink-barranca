/**
 * Catálogo Oficial de 12 Modelos de Vehículos Digitales del Perú (RutaLink V2)
 * Incluye capacidad real, distribución interactiva de asientos, carga en kg y categoría SVG.
 */

export interface VehicleSeatDef {
  id: string;
  label: string;
  type: 'driver' | 'passenger';
  status: 'occupied' | 'free';
  x: number;
  y: number;
}

export interface VehicleModelPreset {
  id: string;
  category: 'MOTOTAXI' | 'SEDAN' | 'STATION_WAGON' | 'SUV' | 'MINIVAN' | 'COMBI' | 'BUS';
  dbType: 'SEDAN' | 'SUV' | 'MINIVAN' | 'COMBI'; // Compatible con ENUM vehicle_type en PostgreSQL
  label: string;
  exampleModel: string;
  passengers: number;
  maxCargoKg: number;
  defaultRoofRack: boolean;
  useCase: string;
  buildSeats: () => VehicleSeatDef[];
}

function makeGridSeats(count: number, cols: number, startY = 28): VehicleSeatDef[] {
  const seats: VehicleSeatDef[] = [
    { id: 'drv', label: 'Chofer', type: 'driver', status: 'occupied', x: 25, y: 12 },
  ];
  const stepY = Math.max(8, Math.floor((86 - startY) / Math.ceil(count / cols)));
  for (let i = 0; i < count; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = Math.round(18 + (col * 64) / Math.max(1, cols - 1));
    const y = Math.min(90, startY + row * stepY);
    seats.push({
      id: `p${i + 1}`,
      label: `Asiento ${i + 1}`,
      type: 'passenger',
      status: 'free',
      x,
      y,
    });
  }
  return seats;
}

export const VEHICLE_MODELS_CATALOG: VehicleModelPreset[] = [
  {
    id: 'mototaxi_torito',
    category: 'MOTOTAXI',
    dbType: 'SEDAN',
    label: 'Mototaxi Torito (3p)',
    exampleModel: 'Bajaj Torito 4T',
    passengers: 3,
    maxCargoKg: 40,
    defaultRoofRack: false,
    useCase: 'Tránsito urbano rápido, mercados y cercado',
    buildSeats: () => [
      { id: 'drv', label: 'Chofer', type: 'driver', status: 'occupied', x: 50, y: 20 },
      { id: 'p1', label: 'Izquierda', type: 'passenger', status: 'free', x: 25, y: 72 },
      { id: 'p2', label: 'Centro', type: 'passenger', status: 'free', x: 50, y: 72 },
      { id: 'p3', label: 'Derecha', type: 'passenger', status: 'free', x: 75, y: 72 },
    ],
  },
  {
    id: 'mototaxi_carguera',
    category: 'MOTOTAXI',
    dbType: 'SEDAN',
    label: 'Motocarguera / Furgón (2p + Carga)',
    exampleModel: 'Wanxin / Zongshen 250cc',
    passengers: 2,
    maxCargoKg: 250,
    defaultRoofRack: true,
    useCase: 'Fletes urbanos, mercados y mudanzas ligeras',
    buildSeats: () => [
      { id: 'drv', label: 'Chofer', type: 'driver', status: 'occupied', x: 50, y: 20 },
      { id: 'p1', label: 'Acompañante 1', type: 'passenger', status: 'free', x: 32, y: 68 },
      { id: 'p2', label: 'Acompañante 2', type: 'passenger', status: 'free', x: 68, y: 68 },
    ],
  },
  {
    id: 'sedan_colectivo',
    category: 'SEDAN',
    dbType: 'SEDAN',
    label: 'Auto Sedán Colectivo (4p)',
    exampleModel: 'Toyota Yaris / Hyundai Accent',
    passengers: 4,
    maxCargoKg: 55,
    defaultRoofRack: false,
    useCase: 'Colectivos rápidos interdistritales y taxi urbano',
    buildSeats: () => [
      { id: 'drv', label: 'Chofer', type: 'driver', status: 'occupied', x: 25, y: 24 },
      { id: 'cop', label: 'Copiloto', type: 'passenger', status: 'free', x: 75, y: 24 },
      { id: 'p1', label: 'Atrás Izq', type: 'passenger', status: 'free', x: 20, y: 70 },
      { id: 'p2', label: 'Atrás Cen', type: 'passenger', status: 'free', x: 50, y: 70 },
      { id: 'p3', label: 'Atrás Der', type: 'passenger', status: 'free', x: 80, y: 70 },
    ],
  },
  {
    id: 'hatchback_urbano',
    category: 'SEDAN',
    dbType: 'SEDAN',
    label: 'Auto Compacto Urbano (4p)',
    exampleModel: 'Kia Picanto / Suzuki Swift',
    passengers: 4,
    maxCargoKg: 40,
    defaultRoofRack: false,
    useCase: 'Carreras ágiles dentro de la ciudad',
    buildSeats: () => [
      { id: 'drv', label: 'Chofer', type: 'driver', status: 'occupied', x: 25, y: 24 },
      { id: 'cop', label: 'Copiloto', type: 'passenger', status: 'free', x: 75, y: 24 },
      { id: 'p1', label: 'Atrás Izq', type: 'passenger', status: 'free', x: 22, y: 70 },
      { id: 'p2', label: 'Atrás Cen', type: 'passenger', status: 'free', x: 50, y: 70 },
      { id: 'p3', label: 'Atrás Der', type: 'passenger', status: 'free', x: 78, y: 70 },
    ],
  },
  {
    id: 'station_wagon_probox',
    category: 'STATION_WAGON',
    dbType: 'SEDAN',
    label: 'Station Wagon con Parrilla (4p)',
    exampleModel: 'Toyota Probox / Succeed',
    passengers: 4,
    maxCargoKg: 120,
    defaultRoofRack: true,
    useCase: 'Compras de mercado, carga rural y encomiendas',
    buildSeats: () => [
      { id: 'drv', label: 'Chofer', type: 'driver', status: 'occupied', x: 25, y: 22 },
      { id: 'cop', label: 'Copiloto', type: 'passenger', status: 'free', x: 75, y: 22 },
      { id: 'p1', label: 'Atrás Izq', type: 'passenger', status: 'free', x: 20, y: 62 },
      { id: 'p2', label: 'Atrás Cen', type: 'passenger', status: 'free', x: 50, y: 62 },
      { id: 'p3', label: 'Atrás Der', type: 'passenger', status: 'free', x: 80, y: 62 },
    ],
  },
  {
    id: 'suv_interdistrital',
    category: 'SUV',
    dbType: 'SUV',
    label: 'SUV Interdistrital (6p)',
    exampleModel: 'Toyota Rush / DFSK Glory',
    passengers: 6,
    maxCargoKg: 90,
    defaultRoofRack: true,
    useCase: 'Viajes cómodos entre distritos y provincias vecinas',
    buildSeats: () => [
      { id: 'drv', label: 'Chofer', type: 'driver', status: 'occupied', x: 25, y: 18 },
      { id: 'cop', label: 'Copiloto', type: 'passenger', status: 'free', x: 75, y: 18 },
      { id: 'p1', label: 'Fila 2 · Izq', type: 'passenger', status: 'free', x: 22, y: 48 },
      { id: 'p2', label: 'Fila 2 · Cen', type: 'passenger', status: 'free', x: 50, y: 48 },
      { id: 'p3', label: 'Fila 2 · Der', type: 'passenger', status: 'free', x: 78, y: 48 },
      { id: 'p4', label: 'Fila 3 · Izq', type: 'passenger', status: 'free', x: 32, y: 78 },
      { id: 'p5', label: 'Fila 3 · Der', type: 'passenger', status: 'free', x: 68, y: 78 },
    ],
  },
  {
    id: 'pickup_4x4_rural',
    category: 'SUV',
    dbType: 'SUV',
    label: 'Camioneta Pick-Up 4x4 (4p + Tolva)',
    exampleModel: 'Toyota Hilux / Nissan Frontier',
    passengers: 4,
    maxCargoKg: 600,
    defaultRoofRack: true,
    useCase: 'Rutas de valle, anexos agrícolas y trochas',
    buildSeats: () => [
      { id: 'drv', label: 'Chofer', type: 'driver', status: 'occupied', x: 25, y: 20 },
      { id: 'cop', label: 'Copiloto', type: 'passenger', status: 'free', x: 75, y: 20 },
      { id: 'p1', label: 'Cabina Izq', type: 'passenger', status: 'free', x: 22, y: 52 },
      { id: 'p2', label: 'Cabina Cen', type: 'passenger', status: 'free', x: 50, y: 52 },
      { id: 'p3', label: 'Cabina Der', type: 'passenger', status: 'free', x: 78, y: 52 },
    ],
  },
  {
    id: 'minivan_6p',
    category: 'MINIVAN',
    dbType: 'MINIVAN',
    label: 'Miniván Colectivo (6p)',
    exampleModel: 'Toyota Avanza / Suzuki Ertiga',
    passengers: 6,
    maxCargoKg: 95,
    defaultRoofRack: false,
    useCase: 'Servicio frecuente urbano y campus universitario',
    buildSeats: () => [
      { id: 'drv', label: 'Chofer', type: 'driver', status: 'occupied', x: 25, y: 18 },
      { id: 'cop', label: 'Copiloto', type: 'passenger', status: 'free', x: 75, y: 18 },
      { id: 'p1', label: 'Fila 2 · Izq', type: 'passenger', status: 'free', x: 25, y: 48 },
      { id: 'p2', label: 'Fila 2 · Der', type: 'passenger', status: 'free', x: 75, y: 48 },
      { id: 'p3', label: 'Fila 3 · Izq', type: 'passenger', status: 'free', x: 20, y: 78 },
      { id: 'p4', label: 'Fila 3 · Cen', type: 'passenger', status: 'free', x: 50, y: 78 },
      { id: 'p5', label: 'Fila 3 · Der', type: 'passenger', status: 'free', x: 80, y: 78 },
    ],
  },
  {
    id: 'minivan_turistica_8p',
    category: 'MINIVAN',
    dbType: 'MINIVAN',
    label: 'Miniván Ejecutiva / Familiar (8p)',
    exampleModel: 'Hyundai H1 / JAC Refine',
    passengers: 8,
    maxCargoKg: 140,
    defaultRoofRack: true,
    useCase: 'Traslados grupales, turismo y salidas interprovinciales',
    buildSeats: () => makeGridSeats(8, 3, 28),
  },
  {
    id: 'combi_14p',
    category: 'COMBI',
    dbType: 'COMBI',
    label: 'Combi Interdistrital (14p)',
    exampleModel: 'Toyota HiAce / Jinbei',
    passengers: 14,
    maxCargoKg: 180,
    defaultRoofRack: true,
    useCase: 'Líneas troncales interdistritales de alta frecuencia',
    buildSeats: () => makeGridSeats(14, 3, 24),
  },
  {
    id: 'custer_24p',
    category: 'BUS',
    dbType: 'COMBI',
    label: 'Cúster / Microbús (24p)',
    exampleModel: 'Toyota Coaster / Mitsubishi Rosa',
    passengers: 24,
    maxCargoKg: 250,
    defaultRoofRack: false,
    useCase: 'Corredores principales y transporte masivo provincial',
    buildSeats: () => makeGridSeats(24, 4, 22),
  },
  {
    id: 'bus_universitario_40p',
    category: 'BUS',
    dbType: 'COMBI',
    label: 'Bus Universitario / Provincial (40p)',
    exampleModel: 'Volkswagen / Mercedes-Benz Bus',
    passengers: 40,
    maxCargoKg: 500,
    defaultRoofRack: false,
    useCase: 'Traslado masivo estudiantil (UNAB) y rutas regionales',
    buildSeats: () => makeGridSeats(40, 4, 20),
  },
];

export function getVehiclePresetById(id?: string): VehicleModelPreset {
  return VEHICLE_MODELS_CATALOG.find((v) => v.id === id) || VEHICLE_MODELS_CATALOG[2];
}
