import type { PublicUser } from '../../../shared/models/user.model';

export interface LoginRequest {
  email: string;
  password: string;
  rememberMe: boolean;
}

export interface LoginResponseData {
  user: PublicUser;
}
