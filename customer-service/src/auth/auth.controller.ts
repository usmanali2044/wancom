import { Body, Controller, Post, Headers } from '@nestjs/common';
import { IsEmail, IsString, Length, MinLength } from 'class-validator';
import { AuthService } from './auth.service';

class LoginDto {
  @IsString()
  username: string;

  @IsString()
  @MinLength(3)
  password: string;
}

class ForgotPasswordDto {
  @IsString()
  username: string;
}

class ResetPasswordDto {
  @IsString()
  username: string;

  @IsString()
  @MinLength(4)
  code: string;

  @IsString()
  @MinLength(6)
  newPassword: string;
}

class ForgotUsernameDto {
  @IsEmail()
  email: string;
}

class RefreshDto {
  @IsString()
  @Length(43, 43)
  refreshToken: string;
}

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('login')
  login(@Body() dto: LoginDto) {
    return this.auth.login(dto.username, dto.password);
  }

  @Post('refresh')
  refresh(@Body() body: RefreshDto) {
    return this.auth.refresh(body.refreshToken);
  }

  @Post('logout')
  logout(@Body() body: RefreshDto, @Headers('authorization') authorization?: string) {
    return this.auth.logout(body.refreshToken, authorization?.match(/^Bearer (.+)$/i)?.[1]);
  }

  @Post('forgot-password')
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.auth.forgotPassword(dto.username);
  }

  @Post('reset-password')
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.auth.resetPassword(dto.username, dto.code, dto.newPassword);
  }

  @Post('forgot-username')
  forgotUsername(@Body() dto: ForgotUsernameDto) {
    return this.auth.forgotUsername(dto.email);
  }
}
