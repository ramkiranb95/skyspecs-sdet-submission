import { Test } from '@nestjs/testing';
import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { AuthService } from './auth.service';
import { PrismaService } from '../prisma/prisma.service';

const mockPrisma = { user: { findUnique: jest.fn() } };
const mockJwt = { sign: jest.fn().mockReturnValue('signed-token') };

describe('AuthService — unit', () => {
  let service: AuthService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: JwtService, useValue: mockJwt },
      ],
    }).compile();
    service = module.get(AuthService);
  });

  it('throws UnauthorizedException when user not found', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null);
    await expect(service.login({ email: 'x@x.com', password: 'pw' })).rejects.toThrow(UnauthorizedException);
  });

  it('throws UnauthorizedException when password is wrong', async () => {
    const hash = await bcrypt.hash('correct', 10);
    mockPrisma.user.findUnique.mockResolvedValue({ id: 'u-1', email: 'x@x.com', passwordHash: hash, role: 'ADMIN', name: 'X' });
    await expect(service.login({ email: 'x@x.com', password: 'wrong' })).rejects.toThrow(UnauthorizedException);
  });

  it('returns access_token and user on valid credentials', async () => {
    const hash = await bcrypt.hash('secret', 10);
    const user = { id: 'u-1', email: 'x@x.com', name: 'X', role: 'ADMIN', passwordHash: hash };
    mockPrisma.user.findUnique.mockResolvedValue(user);

    const result = await service.login({ email: 'x@x.com', password: 'secret' });

    expect(result.access_token).toBe('signed-token');
    expect(result.user).toEqual({ id: 'u-1', email: 'x@x.com', name: 'X', role: 'ADMIN' });
    expect(mockJwt.sign).toHaveBeenCalledWith({ sub: 'u-1', email: 'x@x.com', role: 'ADMIN' });
  });
});
