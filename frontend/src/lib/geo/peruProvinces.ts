/**
 * Catálogo Oficial Completo de las 196 Provincias del Perú (UBIGEO 4 dígitos - INEI)
 * + Motor de Resolución Dinámica por GPS con Histéresis en Fronteras
 * + Registro Multi-Provincia en el Día (sin restricción a la cuenta del usuario).
 */

import { haversineDistanceMeters } from './measure';

export interface PeruProvince {
  ubigeo: string; // 4 dígitos oficiales (ej. "1502" Barranca)
  name: string;
  department: string;
  center: [number, number]; // [lng, lat]
  radiusKm: number; // radio operativo aproximado para bbox/búsqueda y precarga
}

export interface ProvinceVisitEntry {
  ubigeo: string;
  name: string;
  department: string;
  enteredAt: string;
  lastSeenAt: string;
  lat: number;
  lng: number;
}

// Tuple compacta: [ubigeo, nombre, departamento, lng, lat, radiusKm]
type CompactProvince = [string, string, string, number, number, number];

const COMPACT_PROVINCES: CompactProvince[] = [
  // 01 AMAZONAS (7)
  ['0101', 'Chachapoyas', 'Amazonas', -77.8717, -6.2317, 35],
  ['0102', 'Bagua', 'Amazonas', -78.5311, -5.6372, 42],
  ['0103', 'Bongará', 'Amazonas', -77.9681, -5.8586, 35],
  ['0104', 'Condorcanqui', 'Amazonas', -77.8828, -4.5889, 75],
  ['0105', 'Luya', 'Amazonas', -77.9469, -6.1669, 32],
  ['0106', 'Rodríguez de Mendoza', 'Amazonas', -77.4828, -6.3958, 30],
  ['0107', 'Utcubamba', 'Amazonas', -78.4422, -5.7561, 38],
  // 02 ÁNCASH (20)
  ['0201', 'Huaraz', 'Áncash', -77.5278, -9.5278, 30],
  ['0202', 'Aija', 'Áncash', -77.6061, -9.7819, 22],
  ['0203', 'Antonio Raymondi', 'Áncash', -77.0156, -9.0994, 22],
  ['0204', 'Asunción', 'Áncash', -77.3672, -9.1603, 18],
  ['0205', 'Bolognesi', 'Áncash', -77.1478, -10.1517, 34],
  ['0206', 'Carhuaz', 'Áncash', -77.6458, -9.2819, 22],
  ['0207', 'Carlos Fermín Fitzcarrald', 'Áncash', -77.3264, -9.0908, 22],
  ['0208', 'Casma', 'Áncash', -78.3100, -9.4744, 30],
  ['0209', 'Corongo', 'Áncash', -77.8994, -8.5717, 22],
  ['0210', 'Huari', 'Áncash', -77.1722, -9.3556, 32],
  ['0211', 'Huarmey', 'Áncash', -78.1522, -10.0681, 36],
  ['0212', 'Huaylas', 'Áncash', -77.8117, -9.0481, 28],
  ['0213', 'Mariscal Luzuriaga', 'Áncash', -77.3636, -8.8672, 22],
  ['0214', 'Ocros', 'Áncash', -77.3964, -10.4050, 28],
  ['0215', 'Pallasca', 'Áncash', -78.0156, -8.3939, 30],
  ['0216', 'Pomabamba', 'Áncash', -77.4608, -8.8181, 22],
  ['0217', 'Recuay', 'Áncash', -77.4561, -9.7219, 26],
  ['0218', 'Santa', 'Áncash', -78.5783, -9.0745, 38],
  ['0219', 'Sihuas', 'Áncash', -77.6261, -8.5567, 26],
  ['0220', 'Yungay', 'Áncash', -77.7450, -9.1394, 26],
  // 03 APURÍMAC (7)
  ['0301', 'Abancay', 'Apurímac', -72.8814, -13.6339, 34],
  ['0302', 'Andahuaylas', 'Apurímac', -73.3872, -13.6556, 38],
  ['0303', 'Antabamba', 'Apurímac', -72.8878, -14.3658, 34],
  ['0304', 'Aymaraes', 'Apurímac', -73.2439, -14.2944, 38],
  ['0305', 'Cotabambas', 'Apurímac', -72.2147, -14.0150, 34],
  ['0306', 'Chincheros', 'Apurímac', -73.7267, -13.5244, 24],
  ['0307', 'Grau', 'Apurímac', -72.7072, -14.1011, 28],
  // 04 AREQUIPA (8)
  ['0401', 'Arequipa', 'Arequipa', -71.5375, -16.4090, 48],
  ['0402', 'Camaná', 'Arequipa', -72.7111, -16.6236, 42],
  ['0403', 'Caravelí', 'Arequipa', -73.3656, -15.7728, 65],
  ['0404', 'Castilla', 'Arequipa', -72.4667, -15.8333, 52],
  ['0405', 'Caylloma', 'Arequipa', -71.5994, -15.6383, 62],
  ['0406', 'Condesuyos', 'Arequipa', -72.6514, -15.8392, 48],
  ['0407', 'Islay', 'Arequipa', -72.0147, -17.0231, 38],
  ['0408', 'La Unión', 'Arequipa', -72.8936, -15.2117, 40],
  // 05 AYACUCHO (11)
  ['0501', 'Huamanga', 'Ayacucho', -74.2236, -13.1631, 36],
  ['0502', 'Cangallo', 'Ayacucho', -74.1442, -13.6286, 28],
  ['0503', 'Huanca Sancos', 'Ayacucho', -74.3311, -13.9189, 32],
  ['0504', 'Huanta', 'Ayacucho', -74.2486, -12.9397, 36],
  ['0505', 'La Mar', 'Ayacucho', -73.9803, -13.0128, 38],
  ['0506', 'Lucanas', 'Ayacucho', -74.1239, -14.6928, 65],
  ['0507', 'Parinacochas', 'Ayacucho', -73.7844, -15.0169, 46],
  ['0508', 'Páucar del Sara Sara', 'Ayacucho', -73.3461, -15.2761, 30],
  ['0509', 'Sucre', 'Ayacucho', -73.8414, -14.0122, 28],
  ['0510', 'Víctor Fajardo', 'Ayacucho', -74.0650, -13.7519, 30],
  ['0511', 'Vilcas Huamán', 'Ayacucho', -73.9525, -13.6531, 24],
  // 06 CAJAMARCA (13)
  ['0601', 'Cajamarca', 'Cajamarca', -78.5128, -7.1617, 36],
  ['0602', 'Cajabamba', 'Cajamarca', -78.0469, -7.6242, 26],
  ['0603', 'Celendín', 'Cajamarca', -78.1458, -6.8664, 30],
  ['0604', 'Chota', 'Cajamarca', -78.6497, -6.5606, 36],
  ['0605', 'Contumazá', 'Cajamarca', -78.8058, -7.3653, 28],
  ['0606', 'Cutervo', 'Cajamarca', -78.8178, -6.3783, 34],
  ['0607', 'Hualgayoc', 'Cajamarca', -78.5236, -6.6808, 22],
  ['0608', 'Jaén', 'Cajamarca', -78.8078, -5.7072, 42],
  ['0609', 'San Ignacio', 'Cajamarca', -79.0014, -5.1458, 42],
  ['0610', 'San Marcos', 'Cajamarca', -78.1700, -7.3347, 24],
  ['0611', 'San Miguel', 'Cajamarca', -78.8511, -7.0014, 30],
  ['0612', 'San Pablo', 'Cajamarca', -78.8236, -7.1167, 20],
  ['0613', 'Santa Cruz', 'Cajamarca', -78.9461, -6.6258, 24],
  // 07 CALLAO (1)
  ['0701', 'Callao', 'Callao', -77.1259, -12.0566, 14],
  // 08 CUSCO (13)
  ['0801', 'Cusco', 'Cusco', -71.9675, -13.5319, 24],
  ['0802', 'Acomayo', 'Cusco', -71.6844, -13.9197, 22],
  ['0803', 'Anta', 'Cusco', -72.1489, -13.4622, 28],
  ['0804', 'Calca', 'Cusco', -71.9564, -13.3211, 38],
  ['0805', 'Canas', 'Cusco', -71.4317, -14.2194, 28],
  ['0806', 'Canchis', 'Cusco', -71.2261, -14.2694, 36],
  ['0807', 'Chumbivilcas', 'Cusco', -72.0833, -14.4500, 44],
  ['0808', 'Espinar', 'Cusco', -71.4103, -14.7919, 44],
  ['0809', 'La Convención', 'Cusco', -72.6917, -12.8644, 95],
  ['0810', 'Paruro', 'Cusco', -71.8481, -13.7606, 28],
  ['0811', 'Paucartambo', 'Cusco', -71.5922, -13.3156, 44],
  ['0812', 'Quispicanchi', 'Cusco', -71.6272, -13.6889, 48],
  ['0813', 'Urubamba', 'Cusco', -72.1167, -13.3044, 28],
  // 09 HUANCAVELICA (7)
  ['0901', 'Huancavelica', 'Huancavelica', -74.9728, -12.7864, 38],
  ['0902', 'Acobamba', 'Huancavelica', -74.5706, -12.8414, 22],
  ['0903', 'Angaraes', 'Huancavelica', -74.7206, -12.9894, 28],
  ['0904', 'Castrovirreyna', 'Huancavelica', -75.3194, -13.2817, 38],
  ['0905', 'Churcampa', 'Huancavelica', -74.3881, -12.7433, 24],
  ['0906', 'Huaytará', 'Huancavelica', -75.3522, -13.6039, 46],
  ['0907', 'Tayacaja', 'Huancavelica', -74.8689, -12.3967, 36],
  // 10 HUÁNUCO (11)
  ['1001', 'Huánuco', 'Huánuco', -76.2422, -9.9306, 36],
  ['1002', 'Ambo', 'Huánuco', -76.2044, -10.1306, 26],
  ['1003', 'Dos de Mayo', 'Huánuco', -76.8014, -9.8267, 26],
  ['1004', 'Huacaybamba', 'Huánuco', -76.9519, -9.0389, 26],
  ['1005', 'Huamalíes', 'Huánuco', -76.8178, -9.5494, 34],
  ['1006', 'Leoncio Prado', 'Huánuco', -75.9975, -9.2953, 42],
  ['1007', 'Marañón', 'Huánuco', -77.1472, -8.6139, 40],
  ['1008', 'Pachitea', 'Huánuco', -75.9686, -9.9881, 32],
  ['1009', 'Puerto Inca', 'Huánuco', -74.9647, -9.3767, 56],
  ['1010', 'Lauricocha', 'Huánuco', -76.6311, -10.0753, 26],
  ['1011', 'Yarowilca', 'Huánuco', -76.5978, -9.7964, 20],
  // 11 ICA (5)
  ['1101', 'Ica', 'Ica', -75.7286, -14.0678, 48],
  ['1102', 'Chincha', 'Ica', -76.1322, -13.4097, 34],
  ['1103', 'Nasca', 'Ica', -74.9389, -14.8310, 44],
  ['1104', 'Palpa', 'Ica', -75.1856, -14.5336, 24],
  ['1105', 'Pisco', 'Ica', -76.2053, -13.7103, 38],
  // 12 JUNÍN (9)
  ['1201', 'Huancayo', 'Junín', -75.2049, -12.0651, 36],
  ['1202', 'Concepción', 'Junín', -75.3128, -11.9183, 32],
  ['1203', 'Chanchamayo', 'Junín', -75.3311, -11.0558, 42],
  ['1204', 'Jauja', 'Junín', -75.4967, -11.7758, 36],
  ['1205', 'Junín', 'Junín', -75.9928, -11.1589, 32],
  ['1206', 'Satipo', 'Junín', -74.6383, -11.2522, 72],
  ['1207', 'Tarma', 'Junín', -75.6897, -11.4189, 32],
  ['1208', 'Yauli', 'Junín', -75.9025, -11.5206, 36],
  ['1209', 'Chupaca', 'Junín', -75.2881, -12.0619, 24],
  // 13 LA LIBERTAD (12)
  ['1301', 'Trujillo', 'La Libertad', -79.0288, -8.1116, 28],
  ['1302', 'Ascope', 'La Libertad', -79.1078, -7.7144, 32],
  ['1303', 'Bolívar', 'La Libertad', -77.7028, -7.1525, 28],
  ['1304', 'Chepén', 'La Libertad', -79.4292, -7.2269, 24],
  ['1305', 'Julcán', 'La Libertad', -78.4864, -8.0456, 22],
  ['1306', 'Otuzco', 'La Libertad', -78.5639, -7.9036, 28],
  ['1307', 'Pacasmayo', 'La Libertad', -79.5714, -7.4006, 24],
  ['1308', 'Pataz', 'La Libertad', -77.4500, -8.2833, 40],
  ['1309', 'Sánchez Carrión', 'La Libertad', -78.0486, -7.8136, 32],
  ['1310', 'Santiago de Chuco', 'La Libertad', -78.1731, -8.1464, 32],
  ['1311', 'Gran Chimú', 'La Libertad', -78.8178, -7.4806, 24],
  ['1312', 'Virú', 'La Libertad', -78.7522, -8.4169, 34],
  // 14 LAMBAYEQUE (3)
  ['1401', 'Chiclayo', 'Lambayeque', -79.8409, -6.7714, 34],
  ['1402', 'Ferreñafe', 'Lambayeque', -79.7889, -6.6389, 28],
  ['1403', 'Lambayeque', 'Lambayeque', -79.9061, -6.7011, 56],
  // 15 LIMA (10)
  ['1501', 'Lima', 'Lima', -77.0428, -12.0464, 32],
  ['1502', 'Barranca', 'Lima', -77.7604, -10.7512, 24],
  ['1503', 'Cajatambo', 'Lima', -76.9936, -10.4714, 26],
  ['1504', 'Canta', 'Lima', -76.6236, -11.4669, 28],
  ['1505', 'Cañete', 'Lima', -76.3861, -13.0767, 42],
  ['1506', 'Huaral', 'Lima', -77.2072, -11.4950, 38],
  ['1507', 'Huarochirí', 'Lima', -76.3869, -11.8442, 44],
  ['1508', 'Huaura', 'Lima', -77.6061, -11.1067, 36],
  ['1509', 'Oyón', 'Lima', -76.7728, -10.6681, 28],
  ['1510', 'Yauyos', 'Lima', -75.9186, -12.4606, 48],
  // 16 LORETO (8)
  ['1601', 'Maynas', 'Loreto', -73.2516, -3.7437, 110],
  ['1602', 'Alto Amazonas', 'Loreto', -76.1044, -5.8950, 78],
  ['1603', 'Loreto', 'Loreto', -73.5758, -4.5067, 115],
  ['1604', 'Mariscal Ramón Castilla', 'Loreto', -70.5172, -3.9089, 105],
  ['1605', 'Requena', 'Loreto', -73.8481, -5.0656, 110],
  ['1606', 'Ucayali', 'Loreto', -75.0167, -7.3333, 95],
  ['1607', 'Datem del Marañón', 'Loreto', -76.5444, -4.4528, 115],
  ['1608', 'Putumayo', 'Loreto', -72.6681, -2.4444, 120],
  // 17 MADRE DE DIOS (3)
  ['1701', 'Tambopata', 'Madre de Dios', -69.1891, -12.5933, 95],
  ['1702', 'Manu', 'Madre de Dios', -71.3667, -12.2667, 90],
  ['1703', 'Tahuamanu', 'Madre de Dios', -69.5764, -10.9467, 82],
  // 18 MOQUEGUA (3)
  ['1801', 'Mariscal Nieto', 'Moquegua', -70.9357, -17.1983, 48],
  ['1802', 'General Sánchez Cerro', 'Moquegua', -70.9686, -16.6736, 44],
  ['1803', 'Ilo', 'Moquegua', -71.3375, -17.6394, 24],
  // 19 PASCO (3)
  ['1901', 'Pasco', 'Pasco', -76.2561, -10.6836, 42],
  ['1902', 'Daniel Alcides Carrión', 'Pasco', -76.5122, -10.4919, 28],
  ['1903', 'Oxapampa', 'Pasco', -75.4017, -10.5775, 72],
  // 20 PIURA (8)
  ['2001', 'Piura', 'Piura', -80.6328, -5.1945, 48],
  ['2002', 'Ayabaca', 'Piura', -79.7147, -4.6394, 42],
  ['2003', 'Huancabamba', 'Piura', -79.4506, -5.2386, 38],
  ['2004', 'Morropón', 'Piura', -80.1625, -5.0925, 36],
  ['2005', 'Paita', 'Piura', -81.1144, -5.0892, 26],
  ['2006', 'Sullana', 'Piura', -80.6853, -4.9039, 42],
  ['2007', 'Talara', 'Piura', -81.2719, -4.5772, 32],
  ['2008', 'Sechura', 'Piura', -80.8222, -5.5569, 48],
  // 21 PUNO (13)
  ['2101', 'Puno', 'Puno', -70.0219, -15.8402, 46],
  ['2102', 'Azángaro', 'Puno', -70.1961, -14.9086, 42],
  ['2103', 'Carabaya', 'Puno', -70.4317, -14.0706, 62],
  ['2104', 'Chucuito', 'Puno', -69.4594, -16.2156, 38],
  ['2105', 'El Collao', 'Puno', -69.6361, -16.0861, 44],
  ['2106', 'Huancané', 'Puno', -69.7617, -15.2022, 32],
  ['2107', 'Lampa', 'Puno', -70.3656, -15.3636, 42],
  ['2108', 'Melgar', 'Puno', -70.5919, -14.8861, 46],
  ['2109', 'Moho', 'Puno', -69.4986, -15.3606, 22],
  ['2110', 'San Antonio de Putina', 'Puno', -69.8700, -14.9136, 34],
  ['2111', 'San Román', 'Puno', -70.1333, -15.4997, 28],
  ['2112', 'Sandia', 'Puno', -69.4317, -14.3481, 60],
  ['2113', 'Yunguyo', 'Puno', -69.0919, -16.2442, 16],
  // 22 SAN MARTÍN (10)
  ['2201', 'Moyobamba', 'San Martín', -76.9717, -6.0342, 36],
  ['2202', 'Bellavista', 'San Martín', -76.5914, -7.0561, 48],
  ['2203', 'El Dorado', 'San Martín', -76.6936, -6.6156, 24],
  ['2204', 'Huallaga', 'San Martín', -76.7717, -6.9333, 30],
  ['2205', 'Lamas', 'San Martín', -76.5178, -6.4228, 38],
  ['2206', 'Mariscal Cáceres', 'San Martín', -76.7278, -7.1778, 65],
  ['2207', 'Picota', 'San Martín', -76.3306, -6.9194, 28],
  ['2208', 'Rioja', 'San Martín', -77.1667, -6.0567, 30],
  ['2209', 'San Martín', 'San Martín', -76.3656, -6.4869, 42],
  ['2210', 'Tocache', 'San Martín', -76.5122, -8.1878, 44],
  // 23 TACNA (4)
  ['2301', 'Tacna', 'Tacna', -70.2536, -18.0146, 52],
  ['2302', 'Candarave', 'Tacna', -70.2494, -17.2681, 30],
  ['2303', 'Jorge Basadre', 'Tacna', -70.7617, -17.5744, 34],
  ['2304', 'Tarata', 'Tacna', -70.0328, -17.4744, 32],
  // 24 TUMBES (3)
  ['2401', 'Tumbes', 'Tumbes', -80.4515, -3.5669, 26],
  ['2402', 'Contralmirante Villar', 'Tumbes', -80.6781, -3.6806, 28],
  ['2403', 'Zarumilla', 'Tumbes', -80.2731, -3.5031, 20],
  // 25 UCAYALI (4)
  ['2501', 'Coronel Portillo', 'Ucayali', -74.5539, -8.3791, 95],
  ['2502', 'Atalaya', 'Ucayali', -73.7544, -10.7289, 105],
  ['2503', 'Padre Abad', 'Ucayali', -75.5094, -9.0394, 52],
  ['2504', 'Purús', 'Ucayali', -70.7089, -9.7756, 85],
];

export const PERU_PROVINCES: PeruProvince[] = COMPACT_PROVINCES.map(
  ([ubigeo, name, department, lng, lat, radiusKm]) => ({
    ubigeo,
    name,
    department,
    center: [lng, lat],
    radiusKm,
  })
);

export const DEFAULT_PROVINCE_UBIGEO = '1502'; // Barranca, Lima

export function getProvinceByUbigeo(ubigeo: string): PeruProvince {
  return (
    PERU_PROVINCES.find((p) => p.ubigeo === ubigeo) ||
    PERU_PROVINCES.find((p) => p.ubigeo === DEFAULT_PROVINCE_UBIGEO)!
  );
}

/**
 * Resuelve la provincia peruana más cercana a una coordenada WGS84 (lat, lng).
 * Devuelve también la distancia al centroide y las provincias vecinas para precarga.
 */
export function resolveProvinceFromCoords(lat: number, lng: number): {
  province: PeruProvince;
  distanceKm: number;
  nearbyProvinces: PeruProvince[];
} {
  let best = PERU_PROVINCES[0];
  let bestDist = Infinity;

  const scored = PERU_PROVINCES.map((p) => {
    const distM = haversineDistanceMeters({ lat, lng }, { lat: p.center[1], lng: p.center[0] });
    // Normalizamos suavemente por el radio provincial para favorecer provincias compactas (ej. Callao/Barranca)
    const weighted = distM / Math.max(12, p.radiusKm);
    if (weighted < bestDist) {
      bestDist = weighted;
      best = p;
    }
    return { province: p, distKm: distM / 1000 };
  });

  scored.sort((a, b) => a.distKm - b.distKm);
  const bestEntry = scored.find((s) => s.province.ubigeo === best.ubigeo) || scored[0];

  return {
    province: best,
    distanceKm: Number(bestEntry.distKm.toFixed(2)),
    nearbyProvinces: scored
      .filter((s) => s.province.ubigeo !== best.ubigeo)
      .slice(0, 3)
      .map((s) => s.province),
  };
}

/**
 * Busca provincias por nombre, departamento o código UBIGEO (para exploración o simulador).
 */
export function searchProvinces(query: string): PeruProvince[] {
  const q = query
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (!q) return PERU_PROVINCES.slice(0, 12);
  return PERU_PROVINCES.filter((p) => {
    const hay = `${p.name} ${p.department} ${p.ubigeo}`
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    return hay.includes(q);
  }).slice(0, 20);
}

/**
 * Genera un polígono GeoJSON de delimitación operativa aproximada (círculo/octadecágono WGS84)
 * alrededor de la provincia activa mientras se cargan los límites poligonales exactos INEI.
 */
export function createProvinceBoundaryGeoJSON(province: PeruProvince) {
  const [lng, lat] = province.center;
  const steps = 48;
  const latDelta = province.radiusKm / 111.32;
  const lngDelta = province.radiusKm / (111.32 * Math.cos((lat * Math.PI) / 180));

  const ring: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const angle = (i / steps) * Math.PI * 2;
    ring.push([lng + Math.cos(angle) * lngDelta, lat + Math.sin(angle) * latDelta]);
  }

  return {
    type: 'Feature' as const,
    properties: {
      ubigeo: province.ubigeo,
      name: province.name,
      department: province.department,
    },
    geometry: {
      type: 'Polygon' as const,
      coordinates: [ring],
    },
  };
}

/**
 * Calcula un bounding box [minLng, minLat, maxLng, maxLat] para acotar búsquedas
 * exclusivamente a la provincia activa + buffer de frontera de 3 km.
 */
export function getProvinceBBox(province: PeruProvince, bufferKm = 3): [number, number, number, number] {
  const [lng, lat] = province.center;
  const totalKm = province.radiusKm + bufferKm;
  const dLat = totalKm / 111.32;
  const dLng = totalKm / (111.32 * Math.cos((lat * Math.PI) / 180));
  return [lng - dLng, lat - dLat, lng + dLng, lat + dLat];
}

/**
 * Máquina de estados con histéresis para evitar "parpadeos" en fronteras provinciales.
 * Exige 2 lecturas consecutivas en una nueva provincia (o transición explícita) antes de emitir cambio.
 */
export class ProvinceHysteresisTracker {
  private currentUbigeo: string;
  private candidateUbigeo: string | null = null;
  private candidateCount = 0;
  private readonly requiredReadings: number;

  constructor(initialUbigeo = DEFAULT_PROVINCE_UBIGEO, requiredReadings = 2) {
    this.currentUbigeo = initialUbigeo;
    this.requiredReadings = requiredReadings;
  }

  public evaluate(lat: number, lng: number, force = false): {
    changed: boolean;
    province: PeruProvince;
    nearbyProvinces: PeruProvince[];
  } {
    const resolved = resolveProvinceFromCoords(lat, lng);
    const detected = resolved.province;

    if (force || detected.ubigeo === this.currentUbigeo) {
      const changed = force && detected.ubigeo !== this.currentUbigeo;
      this.currentUbigeo = detected.ubigeo;
      this.candidateUbigeo = null;
      this.candidateCount = 0;
      return { changed, province: detected, nearbyProvinces: resolved.nearbyProvinces };
    }

    if (this.candidateUbigeo === detected.ubigeo) {
      this.candidateCount += 1;
    } else {
      this.candidateUbigeo = detected.ubigeo;
      this.candidateCount = 1;
    }

    if (this.candidateCount >= this.requiredReadings) {
      this.currentUbigeo = detected.ubigeo;
      this.candidateUbigeo = null;
      this.candidateCount = 0;
      return { changed: true, province: detected, nearbyProvinces: resolved.nearbyProvinces };
    }

    return {
      changed: false,
      province: getProvinceByUbigeo(this.currentUbigeo),
      nearbyProvinces: resolved.nearbyProvinces,
    };
  }
}
