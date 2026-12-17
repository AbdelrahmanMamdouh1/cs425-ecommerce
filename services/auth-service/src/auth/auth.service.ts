import { ConflictException, Injectable, Logger, OnModuleInit, UnauthorizedException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/mongoose';
import * as bcrypt from 'bcryptjs';
import { Model } from 'mongoose';
import { JwtPayload } from '../common/auth/jwt-payload.interface';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { User, UserDocument } from './schemas/user.schema';

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: 'customer' | 'admin';
}

@Injectable()
export class AuthService implements OnModuleInit {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    @InjectModel(User.name) private readonly users: Model<UserDocument>,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  /** Creates the admin account from ADMIN_EMAIL / ADMIN_PASSWORD if it does not exist yet. */
  async onModuleInit(): Promise<void> {
    const email = this.config.get<string>('ADMIN_EMAIL');
    const password = this.config.get<string>('ADMIN_PASSWORD');
    if (!email || !password) return;
    const exists = await this.users.exists({ email: email.toLowerCase() });
    if (!exists) {
      await this.users.create({
        name: 'Support Admin',
        email,
        passwordHash: await bcrypt.hash(password, 10),
        role: 'admin',
      });
      this.logger.log(`Admin account created: ${email}`);
    }
  }

  async register(dto: RegisterDto) {
    const email = dto.email.toLowerCase();
    if (await this.users.exists({ email })) {
      throw new ConflictException('Email is already registered');
    }
    const user = await this.users.create({
      name: dto.name,
      email,
      passwordHash: await bcrypt.hash(dto.password, 10),
      role: 'customer',
    });
    return this.tokenFor(user);
  }

  async login(dto: LoginDto) {
    const user = await this.users.findOne({ email: dto.email.toLowerCase() });
    if (!user || !(await bcrypt.compare(dto.password, user.passwordHash))) {
      throw new UnauthorizedException('Invalid email or password');
    }
    return this.tokenFor(user);
  }

  async me(userId: string): Promise<PublicUser> {
    const user = await this.users.findById(userId);
    if (!user) throw new NotFoundException('User not found');
    return this.toPublic(user);
  }

  private tokenFor(user: UserDocument) {
    const payload: JwtPayload = {
      sub: user._id.toString(),
      email: user.email,
      name: user.name,
      role: user.role,
    };
    const expiresIn = this.config.get<string>('JWT_EXPIRES_IN') ?? '1d';
    return {
      accessToken: this.jwt.sign(payload, { expiresIn: expiresIn as any }),
      user: this.toPublic(user),
    };
  }

  private toPublic(user: UserDocument): PublicUser {
    return { id: user._id.toString(), name: user.name, email: user.email, role: user.role };
  }
}
