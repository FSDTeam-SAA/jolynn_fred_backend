import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Get,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { AuthService } from './auth.service';
import {
  ChangePasswordDto,
  CreateAuthDto,
  ForgotPasswordDto,
  LoginAuthDto,
  RegisterBusinessOwnerDto,
  RegisterExistingBusinessUserDto,
  RegisterExistingUserBusinessOwnerDto,
  RegisterUserDto,
  ResetPasswordDto,
  ResendVerificationEmailDto,
  SwitchProfileDto,
  VerifyEmailDto,
} from './dto/create-auth.dto';
import type { Request, Response } from 'express';
import { ApiBearerAuth, ApiBody, ApiOperation } from '@nestjs/swagger';
import AuthGuard from 'src/app/middlewares/auth.guard';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register/user')
  @ApiOperation({ summary: 'Register a standard user account' })
  @ApiBody({ type: RegisterUserDto })
  @HttpCode(HttpStatus.CREATED)
  async registerUser(@Body() registerUserDto: RegisterUserDto) {
    const result = await this.authService.registerUser(registerUserDto);

    return {
      message:
        'Your account has been created successfully. Please check your email for confirmation and use the login link to access your account.',
      data: result,
    };
  }

  @Post('register/business-owner')
  @ApiOperation({ summary: 'Register a business owner account' })
  @ApiBody({ type: RegisterBusinessOwnerDto })
  @HttpCode(HttpStatus.CREATED)
  async registerBusinessOwner(
    @Body() registerBusinessOwnerDto: RegisterBusinessOwnerDto,
  ) {
    const result = await this.authService.registerBusinessOwner(
      registerBusinessOwnerDto,
    );

    return {
      message:
        'Your business account has been created successfully. Please check your email for confirmation and use the login link to access your account.',
      data: result,
    };
  }

  @Post('register/business-owner/existing-user')
  @ApiOperation({
    summary: 'Create a business owner profile from an existing user account',
  })
  @ApiBearerAuth('access-token')
  @UseGuards(AuthGuard('user'))
  @ApiBody({ type: RegisterExistingUserBusinessOwnerDto })
  @HttpCode(HttpStatus.CREATED)
  async registerBusinessOwnerForExistingUser(
    @Req() req: Request,
    @Body()
    registerBusinessOwnerDto: RegisterExistingUserBusinessOwnerDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.registerBusinessOwnerForExistingUser(
      req.user!.id,
      registerBusinessOwnerDto,
      res,
    );

    return {
      message:
        'Your business profile has been created and selected successfully.',
      data: result,
    };
  }

  @Post('register/user/existing-business-owner')
  @ApiOperation({
    summary: 'Create an independent user profile for a business account',
  })
  @ApiBearerAuth('access-token')
  @UseGuards(AuthGuard('businessOwner'))
  @ApiBody({ type: RegisterExistingBusinessUserDto })
  @HttpCode(HttpStatus.CREATED)
  async registerUserForExistingBusinessOwner(
    @Req() req: Request,
    @Body() registerUserDto: RegisterExistingBusinessUserDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.registerUserForExistingBusinessOwner(
      req.user!.id,
      registerUserDto,
      res,
    );

    return {
      message:
        'Your personal profile has been created and selected successfully',
      data: result,
    };
  }

  @Post('switch-profile')
  @ApiOperation({ summary: 'Switch the active profile for this session' })
  @ApiBearerAuth('access-token')
  @UseGuards(AuthGuard('user', 'businessOwner'))
  @ApiBody({ type: SwitchProfileDto })
  @HttpCode(HttpStatus.OK)
  async switchProfile(
    @Req() req: Request,
    @Body() switchProfileDto: SwitchProfileDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.switchProfile(
      req.user!.id,
      switchProfileDto,
      res,
    );

    return { message: 'Profile switched successfully', data: result };
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(
    @Body() createAuthDto: LoginAuthDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.login(createAuthDto, res);

    return {
      message: 'User logged in successfully',
      data: result,
    };
  }

  @Get('verify-email')
  async verifyRegistrationEmail(
    @Query('token') token: string,
    @Res() res: Response,
  ) {
    const loginUrl = `${(process.env.FRONTEND_URL || 'https://sidequote.cloud').replace(/\/+$/, '')}/login`;
    try {
      await this.authService.verifyRegistrationEmail(token);
      return res.redirect(`${loginUrl}?verified=true`);
    } catch {
      return res.redirect(`${loginUrl}?verified=false`);
    }
  }

  @Post('forgot-password')
  @ApiOperation({ summary: 'Send password reset OTP using email or username' })
  @ApiBody({ type: ForgotPasswordDto })
  @HttpCode(HttpStatus.OK)
  async forgotPassword(@Body() createAuthDto: ForgotPasswordDto) {
    const result = await this.authService.forgotPassword(
      createAuthDto.identifier,
    );

    return {
      message: 'Email sent successfully',
      data: result,
    };
  }

  @Post('resend-verification-email')
  @ApiOperation({ summary: 'Resend the account email verification link' })
  @ApiBody({ type: ResendVerificationEmailDto })
  @HttpCode(HttpStatus.OK)
  async resendVerificationEmail(
    @Body() resendVerificationEmailDto: ResendVerificationEmailDto,
  ) {
    const result = await this.authService.resendVerificationEmail(
      resendVerificationEmailDto.email,
    );
    return { message: 'Verification email sent successfully', data: result };
  }

  @Post('verify')
  @ApiOperation({ summary: 'Verify OTP sent to email' })
  @ApiBody({ type: VerifyEmailDto })
  @HttpCode(HttpStatus.OK)
  async verifyEmail(@Body() createAuthDto: VerifyEmailDto) {
    const result = await this.authService.verifyEmail(
      createAuthDto.identifier,
      createAuthDto.otp,
    );

    return {
      message: 'Email verified successfully',
      data: result,
    };
  }

  @Post('reset-password')
  @ApiOperation({ summary: 'Reset password after OTP verification' })
  @ApiBody({ type: ResetPasswordDto })
  @HttpCode(HttpStatus.OK)
  async resetPasswordChange(@Body() CreateAuthDto: ResetPasswordDto) {
    const result = await this.authService.resetPasswordChange(
      CreateAuthDto.identifier,
      CreateAuthDto.newPassword,
    );

    return {
      message: 'Password changed successfully',
      data: result,
    };
  }

  @Post('change-password')
  @UseGuards(AuthGuard('user', 'admin', 'businessOwner'))
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Change password for logged in user' })
  @ApiBody({ type: ChangePasswordDto })
  @HttpCode(HttpStatus.OK)
  async changePassword(
    @Body() CreateAuthDto: ChangePasswordDto,
    @Req() req: Request,
  ) {
    const result = await this.authService.changePassword(
      req.user!.id,
      CreateAuthDto.oldPassword,
      CreateAuthDto.newPassword,
    );
    return {
      message: 'Password changed successfully',
      data: result,
    };
  }
}
