/**
 * Authorized platform roles for RouteSphere RBAC.
 */
export enum UserRole {
  DISPATCHER = 'DISPATCHER',
  DRIVER = 'DRIVER',
  WAREHOUSE_OPERATOR = 'WAREHOUSE_OPERATOR',
  CUSTOMER = 'CUSTOMER',
  FLEET_ADMIN = 'FLEET_ADMIN',
}

/**
 * Standard metadata attached to every API response for tracing and pagination.
 */
export interface ApiMeta {
  requestId: string;
  timestamp: string;
  version?: string;
  pagination?: {
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
  };
}

/**
 * Field-level or structured error detail.
 */
export interface ApiErrorDetail {
  field?: string;
  issue: string;
}

/**
 * Structured error payload returned on failed API requests.
 */
export interface ApiError {
  code: string;
  message: string;
  details?: ApiErrorDetail[];
}

/**
 * Standard success envelope.
 */
export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
  meta: ApiMeta;
}

/**
 * Standard error envelope.
 */
export interface ApiErrorResponse {
  success: false;
  error: ApiError;
  meta: ApiMeta;
}

/**
 * Discriminated union representing all RouteSphere API responses.
 */
export type ApiResponse<T> = ApiSuccessResponse<T> | ApiErrorResponse;
