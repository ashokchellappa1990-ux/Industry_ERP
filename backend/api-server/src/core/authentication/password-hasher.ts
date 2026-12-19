import argon2 from 'argon2';
import { securityConfig } from '../../config/security.config';

export async function hashPassword(plainPassword: string): Promise<string> {
  return argon2.hash(plainPassword, {
    type: argon2.argon2id,
    memoryCost: securityConfig.argon2.memoryCost,
    timeCost: securityConfig.argon2.timeCost,
    parallelism: securityConfig.argon2.parallelism,
  });
}

export async function verifyPassword(passwordHash: string, plainPassword: string): Promise<boolean> {
  try {
    return await argon2.verify(passwordHash, plainPassword);
  } catch {
    return false;
  }
}
