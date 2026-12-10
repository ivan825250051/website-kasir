import bcrypt from 'bcryptjs';

const BCRYPT_COST = 12;

export function isHashed(password?: string | null): boolean {
  if (!password) return false;
  return (
    password.startsWith('$2a$') ||
    password.startsWith('$2b$') ||
    password.startsWith('$2y$')
  );
}

export function hashPassword(plainPassword: string): string {
  const salt = bcrypt.genSaltSync(BCRYPT_COST);
  return bcrypt.hashSync(plainPassword, salt);
}

export function hashIfNeeded(password: string): string {
  if (!password || isHashed(password)) {
    return password;
  }
  return hashPassword(password);
}

export function verifyPassword(
  inputPassword?: string | null,
  dbPassword?: string | null
): boolean {
  if (inputPassword == null || dbPassword == null) {
    return false;
  }
  if (isHashed(dbPassword)) {
    try {
      const normalized = dbPassword.startsWith('$2y$')
        ? `$2a$${dbPassword.slice(4)}`
        : dbPassword;
      return bcrypt.compareSync(inputPassword, normalized);
    } catch {
      return false;
    }
  }
  return inputPassword === dbPassword;
}
