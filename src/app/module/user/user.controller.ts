import {
  Controller,
  Get,
  Post,
  Body,
  UseInterceptors,
  HttpCode,
  HttpStatus,
  UseGuards,
  UploadedFile,
  UploadedFiles,
  Req,
  Param,
  Query,
  Put,
  Delete,
} from '@nestjs/common';
import { UserService } from './user.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { DeleteUserDto } from './dto/delete-user.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import {
  FileFieldsInterceptor,
  FileInterceptor,
} from '@nestjs/platform-express';
import { fileUpload } from 'src/app/helpers/fileUploder';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiParam,
  ApiQuery,
} from '@nestjs/swagger';
import AuthGuard from 'src/app/middlewares/auth.guard';
import { ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import pick from 'src/app/helpers/pick';

@ApiTags('User')
@Controller('user')
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Post()
  @ApiOperation({
    summary: 'create user',
  })
  @ApiBearerAuth('access-token')
  @ApiConsumes('multipart/form-data')
  @UseGuards(AuthGuard('admin'))
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: 'profilePicture', maxCount: 1 },
        { name: 'csvFile', maxCount: 1 },
      ],
      fileUpload.uploadConfig,
    ),
  )
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        firstName: { type: 'string', example: '' },
        lastName: { type: 'string', example: '' },
        email: { type: 'string', example: '' },
        username: { type: 'string', example: '' },
        password: { type: 'string', example: '' },
        role: {
          type: 'string',
          enum: ['user', 'admin', 'businessOwner'],
        },
        gender: {
          type: 'string',
          enum: ['male', 'female'],
        },
        phoneNumber: { type: 'string', example: '' },
        businessName: { type: 'string', example: '' },
        businessEmail: { type: 'string', example: '' },
        businessWebsiteUrl: { type: 'string', example: '' },
        serviceArea: { type: 'string', example: '' },
        category: { type: 'string', example: '' },
        profilePicture: {
          type: 'string',
          format: 'binary',
        },
        csvFile: {
          type: 'string',
          format: 'binary',
        },
        tag: {
          type: 'string',
          example: '',
        },
        dateOfBirth: {
          type: 'string',
          example: '',
        },
        country: {
          type: 'string',
          example: '',
        },
        city: {
          type: 'string',
          example: '',
        },
        state: {
          type: 'string',
          example: '',
        },
        address: {
          type: 'string',
          example: '',
        },
        agreementAccepted: {
          type: 'boolean',
        },
        verifiedForget: {
          type: 'boolean',
        },
        status: {
          type: 'string',
          enum: ['pending', 'active', 'rejected', 'suspended'],
          example: '',
        },
        stripeAccountId: {
          type: 'string',
          example: '',
        },
      },
    },
  })
  @HttpCode(HttpStatus.CREATED)
  async createUser(
    @Body() createUserDto: CreateUserDto,
    @UploadedFiles()
    files: {
      profilePicture?: Express.Multer.File[];
      csvFile?: Express.Multer.File[];
    },
  ) {
    const result = await this.userService.createUser(createUserDto, {
      profilePicture: files?.profilePicture?.[0],
      csvFile: files?.csvFile?.[0],
    });

    return {
      message: 'User created successfully',
      data: result,
    };
  }

  @Get()
  @ApiOperation({
    summary: 'Get the all user',
  })
  @ApiBearerAuth('access-token')
  @ApiQuery({
    name: 'searchTerm',
    required: false,
    type: String,
    example: '',
    description: 'Search by ',
  })
  @ApiQuery({
    name: 'email',
    required: false,
    type: String,
    example: '',
    description: 'Filter by exact email value',
  })
  @ApiQuery({
    name: 'role',
    required: false,
    type: String,
    example: '',
    description: 'Filter by role value',
  })
  @ApiQuery({
    name: 'gender',
    required: false,
    type: String,
    example: '',
    description: 'Filter by gender value',
  })
  @ApiQuery({
    name: 'phoneNumber',
    required: false,
    type: String,
    example: '',
    description: 'Filter by phoneNumber value',
  })
  @ApiQuery({
    name: 'username',
    required: false,
    type: String,
    example: '',
    description: 'Filter by username value',
  })
  @ApiQuery({
    name: 'businessName',
    required: false,
    type: String,
    example: '',
    description: 'Filter by businessName value',
  })
  @ApiQuery({
    name: 'country',
    required: false,
    type: String,
    example: '',
    description: 'Filter by country value',
  })
  @ApiQuery({
    name: 'city',
    required: false,
    type: String,
    example: '',
    description: 'Filter by city value',
  })
  @ApiQuery({
    name: 'address',
    required: false,
    type: String,
    example: '',
    description: 'Filter by address value',
  })
  @ApiQuery({
    name: 'status',
    required: false,
    type: String,
    example: '',
    description: 'Filter by status value',
  })
  @ApiQuery({
    name: 'page',
    required: false,
    type: Number,
    example: 1,
    description: 'Page number. Default is 1',
  })
  @ApiQuery({
    name: 'limit',
    required: false,
    type: Number,
    example: 10,
    description: 'Items per page. Default is 10',
  })
  @ApiQuery({
    name: 'sortBy',
    required: false,
    type: String,
    example: 'createdAt',
    description: 'Sort field. Default is createdAt',
  })
  @ApiQuery({
    name: 'sortOrder',
    required: false,
    enum: ['asc', 'desc'],
    example: 'desc',
    description: 'Sort order. Default is desc',
  })
  @UseGuards(AuthGuard('admin'))
  @HttpCode(HttpStatus.OK)
  async getAllUser(@Req() req: Request) {
    const params = pick(req.query, [
      'searchTerm',
      'email',
      'username',
      'businessName',
      'role',
      'status',
    ]);
    const options = pick(req.query, ['limit', 'page', 'sortBy', 'sortOrder']);
    const result = await this.userService.getAllUser(params, options);

    return {
      message: 'User fetched successfully',
      meta: result.meta,
      data: result.data,
    };
  }

  @Get('profile')
  @ApiOperation({
    summary: 'Get the profile of the currently authenticated user',
  })
  @ApiBearerAuth('access-token')
  @UseGuards(AuthGuard('admin', 'user', 'businessOwner'))
  @HttpCode(HttpStatus.OK)
  async getProfile(@Req() req: Request) {
    const user = await this.userService.getProfile(
      req.user!.id,
      req.user!.role,
    );
    return {
      message: 'User fetched successfully',
      data: user,
    };
  }

  @Get('public/:username')
  @ApiOperation({
    summary: 'Get a public business owner profile by username',
  })
  @ApiParam({
    name: 'username',
    required: true,
    type: String,
    example: 'acme_plumbing',
    description: 'Public business profile username',
  })
  @ApiQuery({
    name: 'serviceId',
    required: false,
    type: String,
    description: 'Matched service id whose view count should be incremented',
  })
  @ApiQuery({
    name: 'serviceSlug',
    required: false,
    type: String,
    description: 'Public service slug whose view count should be incremented',
  })
  @HttpCode(HttpStatus.OK)
  async getPublicBusinessProfile(
    @Param('username') username: string,
    @Query('serviceId') serviceId?: string,
    @Query('serviceSlug') serviceSlug?: string,
  ) {
    const result = await this.userService.getPublicBusinessProfileByUsername(
      username,
      serviceId,
      serviceSlug,
    );

    return {
      message: 'Public business profile fetched successfully',
      data: result,
    };
  }

  @Put('profile')
  @ApiOperation({
    summary: 'Update the profile of the currently authenticated user',
  })
  @ApiBearerAuth('access-token')
  @ApiConsumes('multipart/form-data')
  @UseGuards(AuthGuard('admin', 'user', 'businessOwner'))
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: 'profilePicture', maxCount: 1 },
        { name: 'backgroundImage', maxCount: 1 },
      ],
      fileUpload.uploadConfig,
    ),
  )
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        firstName: { type: 'string', example: '' },
        lastName: { type: 'string', example: '' },
        email: { type: 'string', example: '' },
        username: { type: 'string', example: '' },
        gender: { type: 'string', enum: ['male', 'female'] },
        phoneNumber: { type: 'string', example: '' },
        businessName: { type: 'string', example: '' },
        businessEmail: { type: 'string', example: '' },
        businessWebsiteUrl: { type: 'string', example: '' },
        serviceArea: { type: 'string', example: '' },
        category: { type: 'string', example: '' },
        country: { type: 'string', example: '' },
        city: { type: 'string', example: '' },
        state: { type: 'string', example: '' },
        address: { type: 'string', example: '' },
        postcode: { type: 'string', example: '' },
        bio: { type: 'string', example: '' },
        dateOfBirth: { type: 'string', example: '' },
        profilePicture: {
          type: 'string',
          format: 'binary',
        },
        backgroundImage: {
          type: 'string',
          format: 'binary',
        },
      },
    },
  })
  @HttpCode(HttpStatus.OK)
  async updateProfile(
    @Req() req: Request,
    @Body() updateProfileDto: UpdateProfileDto,
    @UploadedFiles()
    files?: {
      profilePicture?: Express.Multer.File[];
      backgroundImage?: Express.Multer.File[];
    },
  ) {
    const result = await this.userService.updateMyProfile(
      req.user!.id,
      req.user!.role,
      updateProfileDto,
      {
        profilePicture: files?.profilePicture?.[0],
        backgroundImage: files?.backgroundImage?.[0],
      },
    );
    return {
      message: 'User updated successfully',
      data: result,
    };
  }

  @Get('public-business/:ownerId')
  @ApiOperation({
    summary: 'Get public business owner profile overview',
  })
  @ApiParam({
    name: 'ownerId',
    required: true,
    type: String,
    example: '',
    description: 'Business owner user id',
  })
  @ApiQuery({
    name: 'serviceId',
    required: false,
    type: String,
    description: 'Matched service id whose view count should be incremented',
  })
  @ApiBody({ type: UpdateUserDto })
  @HttpCode(HttpStatus.OK)
  async getPublicBusinessOverview(
    @Param('ownerId') ownerId: string,
    @Query('serviceId') serviceId?: string,
  ) {
    const result = await this.userService.getPublicBusinessOverview(
      ownerId,
      serviceId,
    );

    return {
      message: 'Business profile fetched successfully',
      data: result,
    };
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Get single user by id',
  })
  @ApiParam({
    name: 'id',
    required: true,
    type: String,
    example: '',
    description: 'User id',
  })
  @HttpCode(HttpStatus.OK)
  async getSingleUser(@Param('id') id: string) {
    const result = await this.userService.getSingleUser(id);

    return {
      message: 'User fetched successfully',
      data: result,
    };
  }

  @Put(':id')
  @ApiOperation({
    summary: 'Update user by id',
  })
  @ApiBearerAuth('access-token')
  @ApiConsumes('multipart/form-data')
  @UseGuards(AuthGuard('admin'))
  @UseInterceptors(FileInterceptor('profilePicture', fileUpload.uploadConfig))
  @ApiBody({ type: UpdateUserDto })
  @HttpCode(HttpStatus.OK)
  async updateUser(
    @Param('id') id: string,
    @Body() updateUserDto: UpdateUserDto,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    const result = await this.userService.updateUser(id, updateUserDto, file);

    return {
      message:
        updateUserDto.status === 'rejected'
          ? 'Account rejected and all related information deleted successfully.'
          : 'User updated successfully',
      data: result,
    };
  }

  @Delete('profile')
  @ApiOperation({
    summary: 'Delete the active personal or business profile and all its data',
  })
  @ApiBearerAuth('access-token')
  @UseGuards(AuthGuard('user', 'businessOwner'))
  @HttpCode(HttpStatus.OK)
  async deleteOwnProfile(@Req() req: Request) {
    const result = await this.userService.deleteOwnProfile(
      req.user!.id,
      req.user!.role,
    );

    return {
      message: result.accountDeleted
        ? 'Account and all related data deleted successfully.'
        : `${result.deletedProfile === 'user' ? 'Personal' : 'Business'} profile and all related data deleted successfully.`,
      data: result.user,
    };
  }

  @Delete(':id')
  @ApiOperation({
    summary:
      'Delete a selected personal or business profile and all related data',
  })
  @ApiBearerAuth('access-token')
  @UseGuards(AuthGuard('admin'))
  @ApiParam({
    name: 'id',
    required: true,
    type: String,
    example: '',
    description: 'User id',
  })
  @HttpCode(HttpStatus.OK)
  @ApiBody({ type: DeleteUserDto })
  async deleteUser(
    @Param('id') id: string,
    @Body() deleteUserDto: DeleteUserDto,
  ) {
    const result = await this.userService.deleteUser(
      id,
      deleteUserDto.reason,
      deleteUserDto.profileRole,
    );

    return {
      message: result.accountDeleted
        ? 'Account and all related data deleted successfully.'
        : `${result.deletedProfile === 'user' ? 'Personal' : 'Business'} profile and all related data deleted successfully.`,
      data: result.user,
    };
  }
}
