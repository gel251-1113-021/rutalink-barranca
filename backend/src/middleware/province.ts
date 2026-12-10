import { Request, Response, NextFunction } from 'express';

export interface ProvinceRequest extends Request {
  provinceUbigeo?: string;
}

const UBIGEO_REGEX = /^\d{4}$/;

/**
 * Inyecta el contexto dinámico de provincia (UBIGEO 4 dígitos) en cada petición.
 * Prioriza cabecera X-Province-Id, luego ?ubigeo=, y por defecto '1502' (Barranca).
 */
export function attachProvinceContext(
  req: ProvinceRequest,
  _res: Response,
  next: NextFunction
): void {
  const headerVal = req.headers['x-province-id'];
  const queryVal = req.query.ubigeo;

  const candidate =
    typeof headerVal === 'string'
      ? headerVal.trim()
      : typeof queryVal === 'string'
      ? queryVal.trim()
      : '';

  req.provinceUbigeo = UBIGEO_REGEX.test(candidate) ? candidate : '1502';
  next();
}
