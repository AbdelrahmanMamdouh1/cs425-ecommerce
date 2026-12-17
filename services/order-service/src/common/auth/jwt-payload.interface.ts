// BASE FILE — do not modify. The data inside every access token issued by auth-service.
export interface JwtPayload {
  sub: string; // user id
  email: string;
  name: string;
  role: 'customer' | 'admin';
  iat?: number;
  exp?: number;
}
