export interface SessionUser {
  id: string;
  username: string;
  role: "admin";
  iat?: number;
  exp?: number;
}

export interface AuthResponse {
  success: boolean;
  message?: string;
  user?: SessionUser;
}
