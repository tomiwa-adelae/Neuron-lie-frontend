export type Role =
  | 'LIE'
  | 'ZONAL_COORD'
  | 'EMIS_OFFICER'
  | 'EXEC_VIEW'
  | 'SYS_ADMIN';

export type UserStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface AuthenticatedUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: Role;
  status: UserStatus;
  lgaId: string | null;
  zoneId: string | null;
}

export interface RegisterInput {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  phoneNumber?: string;
  lgaId: string;
}

export interface School {
  id: string;
  name: string;
  code: string;
  address: string | null;
  lgaId: string;
}

export interface CreateInspectionInput {
  clientId: string;
  schoolId: string;
  perimeterSecurityCondition: string;
  securityGuardPresent: boolean;
  distanceToSecurityPostKm: number;
  roadAccessCondition: string;
  securityIncidentLast60Days: boolean;
  securityIncidentDescription?: string;
  vulnerabilityRating: number;
  observations?: string;
  latitude: number;
  longitude: number;
}

export interface InspectionResult {
  id: string;
  clientId: string;
  schoolId: string;
  submittedAt: string;
}

export interface Lga {
  id: string;
  name: string;
  zoneId: string;
}

export interface Zone {
  id: string;
  name: string;
}

export interface UserSummary {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phoneNumber: string | null;
  role: Role;
  status: UserStatus;
  isActive: boolean;
  lgaId: string | null;
  zoneId: string | null;
  createdAt: string;
}

export interface UpdateUserInput {
  role?: Role;
  lgaId?: string;
  zoneId?: string;
  isActive?: boolean;
}

export interface InspectionListItem {
  id: string;
  clientId: string;
  schoolId: string;
  school: { id: string; name: string; code: string; lgaId: string };
  inspectorId: string;
  inspector: { id: string; firstName: string; lastName: string };
  perimeterSecurityCondition: string;
  securityGuardPresent: boolean;
  distanceToSecurityPostKm: number;
  roadAccessCondition: string;
  securityIncidentLast60Days: boolean;
  vulnerabilityRating: number;
  latitude: number;
  longitude: number;
  submittedAt: string;
  createdAt: string;
}

export interface PageMeta {
  total: number;
  page: number;
  pageSize: number;
}

export function dashboardRouteForRole(role: Role): string {
  switch (role) {
    case 'LIE':
      return '/submit';
    case 'SYS_ADMIN':
      return '/admin';
    default:
      return '/dashboard';
  }
}
