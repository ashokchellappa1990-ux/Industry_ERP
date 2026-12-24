import type { PublicUser } from '../../../shared/models/user.model';

export interface LoginRequest {
  email: string;
  password: string;
  rememberMe: boolean;
}

export interface LoginResponseData {
  user: PublicUser;
}

export interface RegisterRequest {
  username: string;
  fullName: string;
  email: string;
  mobileNumber: string;
  password: string;
  confirmPassword: string;
}

export interface RegisterResponseData {
  user: PublicUser;
}

export interface UsernameAvailabilityResponseData {
  username: string;
  available: boolean;
}
