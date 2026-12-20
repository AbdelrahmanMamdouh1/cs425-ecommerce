import { SetMetadata } from '@nestjs/common';

export const ROLES_KEY = 'roles';
export type Role = 'customer' | 'admin';

// @Roles('admin') stores ['admin'] as metadata on the route; RolesGuard reads it with Reflector.
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);
