import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import type { Request } from 'express';
import pick from 'src/app/helpers/pick';
import { fileUpload } from 'src/app/helpers/fileUploder';
import AuthGuard from 'src/app/middlewares/auth.guard';
import { ActiveBusinessOwnerGuard } from 'src/app/middlewares/active-business-owner.guard';
import { FileInterceptor } from '@nestjs/platform-express';
import { ServiceService } from './service.service';
import { SearchDataService } from '../search-data/search-data.service';
import { CreateServiceDto } from './dto/create-service.dto';
import { UpdateServiceDto } from './dto/update-service.dto';

@ApiTags('Service')
@Controller('service')
export class ServiceController {
  constructor(
    private readonly serviceService: ServiceService,
    private readonly searchDataService: SearchDataService,
  ) {}

  @Post()
  @ApiOperation({ summary: 'Create a new service for the logged in business' })
  @ApiBearerAuth('access-token')
  @ApiConsumes('multipart/form-data')
  @UseGuards(AuthGuard('businessOwner', 'admin'), ActiveBusinessOwnerGuard)
  @UseInterceptors(FileInterceptor('logo', fileUpload.uploadConfig))
  @ApiBody({ type: CreateServiceDto })
  @HttpCode(HttpStatus.CREATED)
  async createService(
    @Req() req: Request,
    @Body() createServiceDto: CreateServiceDto,
    @UploadedFile() logoFile?: Express.Multer.File,
  ) {
    const result = await this.serviceService.createService(
      req.user!.id,
      createServiceDto,
      logoFile,
    );

    return {
      message: 'Service created successfully',
      data: result,
    };
  }

  @Get()
  @ApiOperation({
    summary: 'Get all services publicly for all users with or without login',
  })
  @ApiQuery({
    name: 'searchTerm',
    required: false,
    type: String,
    example: '',
    description: 'Search by service title, description, or business keywords',
  })
  @ApiQuery({
    name: 'title',
    required: false,
    type: String,
    example: '',
    description: 'Filter by exact title',
  })
  @ApiQuery({
    name: 'page',
    required: false,
    type: Number,
    example: 1,
  })
  @ApiQuery({
    name: 'limit',
    required: false,
    type: Number,
    example: 10,
  })
  @HttpCode(HttpStatus.OK)
  async getAllPublicServices(@Req() req: Request) {
    const params = pick(req.query, ['searchTerm', 'title']);
    const options = pick(req.query, ['limit', 'page', 'sortBy', 'sortOrder']);
    await this.searchDataService.recordKeyword(
      (params.searchTerm || params.title) as string,
    );
    const result = await this.serviceService.getAllPublicServices(
      params,
      options,
    );

    return {
      message: 'Services fetched successfully',
      meta: result.meta,
      data: result.data,
    };
  }

  @Post(':id/view')
  @ApiOperation({ summary: 'Record a public service view' })
  @ApiParam({
    name: 'id',
    required: true,
    type: String,
    description: 'Service id',
  })
  @HttpCode(HttpStatus.OK)
  async recordPublicServiceView(@Param('id') id: string) {
    const result = await this.serviceService.recordPublicServiceView(id);

    return {
      message: 'Service view recorded successfully',
      data: result,
    };
  }

  @Get('my-services')
  @ApiOperation({ summary: 'Get services owned by the logged in business' })
  @ApiBearerAuth('access-token')
  @ApiQuery({
    name: 'searchTerm',
    required: false,
    type: String,
    example: '',
    description: 'Search by service title or description',
  })
  @ApiQuery({
    name: 'title',
    required: false,
    type: String,
    example: '',
    description: 'Filter by exact title',
  })
  @ApiQuery({
    name: 'page',
    required: false,
    type: Number,
    example: 1,
  })
  @ApiQuery({
    name: 'limit',
    required: false,
    type: Number,
    example: 10,
  })
  @ApiQuery({
    name: 'sortBy',
    required: false,
    type: String,
    example: 'createdAt',
  })
  @ApiQuery({
    name: 'sortOrder',
    required: false,
    enum: ['asc', 'desc'],
    example: 'desc',
  })
  @UseGuards(AuthGuard('businessOwner', 'admin'))
  @HttpCode(HttpStatus.OK)
  async getMyServices(@Req() req: Request) {
    const params = pick(req.query, ['searchTerm', 'title']);
    const options = pick(req.query, ['limit', 'page', 'sortBy', 'sortOrder']);
    const result = await this.serviceService.getMyServices(
      req.user!.id,
      params,
      options,
    );

    return {
      message: 'Services fetched successfully',
      meta: result.meta,
      data: result.data,
    };
  }

  @Get('search/business-owners')
  @ApiOperation({
    summary: 'Globally search active business owners with optional filters',
  })
  @ApiQuery({
    name: 'service',
    required: false,
    type: String,
    example: 'plumbing',
    description:
      'Case-insensitive partial search by service title, description, business keywords, service category, or subcategory fields',
  })
  @ApiQuery({
    name: 'state',
    required: false,
    type: String,
    example: 'Texas',
    description: 'Case-insensitive exact state filter',
  })
  @ApiQuery({
    name: 'city',
    required: false,
    type: String,
    example: 'Austin',
    description: 'Case-insensitive exact city filter',
  })
  @ApiQuery({
    name: 'zipcode',
    required: false,
    type: String,
    example: '10001',
    description: 'Case-insensitive exact zipcode filter',
  })
  @ApiQuery({
    name: 'searchTerm',
    required: false,
    type: String,
    example: '',
    description:
      'Global case-insensitive partial search across public business-profile, service, service-category, and subcategory fields',
  })
  @ApiQuery({
    name: 'category',
    required: false,
    type: String,
    example: 'Plumbers',
    description: 'Filter by exact category',
  })
  @ApiQuery({
    name: 'location',
    required: false,
    type: String,
    example: 'Denver',
    description:
      'Flexible location filter across city, state, country, address, or service area',
  })
  @ApiQuery({
    name: 'minimumRating',
    required: false,
    type: Number,
    example: 4,
    description:
      'Filter businesses with rating greater than or equal to this value',
  })
  @ApiQuery({
    name: 'page',
    required: false,
    type: Number,
    example: 1,
  })
  @ApiQuery({
    name: 'limit',
    required: false,
    type: Number,
    example: 10,
  })
  @ApiQuery({
    name: 'sortBy',
    required: false,
    type: String,
    example: 'rating',
  })
  @ApiQuery({
    name: 'sortOrder',
    required: false,
    enum: ['asc', 'desc'],
    example: 'desc',
  })
  @HttpCode(HttpStatus.OK)
  async searchBusinessOwnersByService(@Req() req: Request) {
    const params = pick(req.query, [
      'service',
      'state',
      'city',
      'zipcode',
      'searchTerm',
      'category',
      'location',
      'minimumRating',
    ]);
    const options = pick(req.query, ['limit', 'page', 'sortBy', 'sortOrder']);
    await this.searchDataService.recordKeyword(
      (params.searchTerm || params.service) as string,
    );
    const result = await this.serviceService.searchBusinessOwnersByService(
      params,
      options,
    );

    return {
      message: 'Business owners fetched successfully',
      meta: result.meta,
      data: result.data,
    };
  }

  @Get('my-services/:id')
  @ApiOperation({ summary: 'Get a single owned service by id' })
  @ApiBearerAuth('access-token')
  @UseGuards(AuthGuard('businessOwner', 'admin'))
  @ApiParam({
    name: 'id',
    required: true,
    type: String,
    description: 'Service id',
  })
  @HttpCode(HttpStatus.OK)
  async getOwnServiceById(@Param('id') id: string, @Req() req: Request) {
    const result = await this.serviceService.getOwnServiceById(
      id,
      req.user!.id,
    );

    return {
      message: 'Service fetched successfully',
      data: result,
    };
  }

  @Get('owner/:ownerId')
  @ApiOperation({
    summary: 'Get public services for a business owner',
  })
  @ApiParam({
    name: 'ownerId',
    required: true,
    type: String,
    description: 'Business owner user id',
  })
  @ApiQuery({
    name: 'searchTerm',
    required: false,
    type: String,
    example: '',
    description: 'Search by service title or description',
  })
  @ApiQuery({
    name: 'title',
    required: false,
    type: String,
    example: '',
    description: 'Filter by exact title',
  })
  @ApiQuery({
    name: 'page',
    required: false,
    type: Number,
    example: 1,
  })
  @ApiQuery({
    name: 'limit',
    required: false,
    type: Number,
    example: 10,
  })
  @ApiQuery({
    name: 'sortBy',
    required: false,
    type: String,
    example: 'createdAt',
  })
  @ApiQuery({
    name: 'sortOrder',
    required: false,
    enum: ['asc', 'desc'],
    example: 'desc',
  })
  @HttpCode(HttpStatus.OK)
  async getPublicServicesByOwner(
    @Param('ownerId') ownerId: string,
    @Req() req: Request,
  ) {
    const params = pick(req.query, ['searchTerm', 'title']);
    const options = pick(req.query, ['limit', 'page', 'sortBy', 'sortOrder']);
    const result = await this.serviceService.getPublicServicesByOwner(
      ownerId,
      params,
      options,
    );

    return {
      message: 'Services fetched successfully',
      meta: result.meta,
      data: result.data,
    };
  }
  @Get(':id/business-owners')
  @ApiOperation({
    summary:
      'Get business owners who provide the selected service, for all users with or without login',
  })
  @ApiParam({
    name: 'id',
    required: true,
    type: String,
    description: 'Selected service id',
  })
  @ApiQuery({
    name: 'searchTerm',
    required: false,
    type: String,
    example: '',
    description: 'Search by business name, category, or location',
  })
  @ApiQuery({
    name: 'businessName',
    required: false,
    type: String,
    example: '',
    description: 'Filter by exact business name',
  })
  @ApiQuery({
    name: 'category',
    required: false,
    type: String,
    example: '',
    description: 'Filter by exact category',
  })
  @ApiQuery({
    name: 'city',
    required: false,
    type: String,
    example: '',
    description: 'Filter by exact city',
  })
  @ApiQuery({
    name: 'state',
    required: false,
    type: String,
    example: '',
    description: 'Filter by exact state',
  })
  @ApiQuery({
    name: 'location',
    required: false,
    type: String,
    example: 'Austin',
    description:
      'Flexible location filter across city, state, country, address, or service area',
  })
  @ApiQuery({
    name: 'minimumRating',
    required: false,
    type: Number,
    example: 4,
    description:
      'Filter businesses with rating greater than or equal to this value',
  })
  @ApiQuery({
    name: 'page',
    required: false,
    type: Number,
    example: 1,
  })
  @ApiQuery({
    name: 'limit',
    required: false,
    type: Number,
    example: 10,
  })
  @ApiQuery({
    name: 'sortBy',
    required: false,
    type: String,
    example: 'createdAt',
  })
  @ApiQuery({
    name: 'sortOrder',
    required: false,
    enum: ['asc', 'desc'],
    example: 'desc',
  })
  @HttpCode(HttpStatus.OK)
  async getBusinessOwnersByService(
    @Param('id') id: string,
    @Req() req: Request,
  ) {
    const params = pick(req.query, [
      'searchTerm',
      'businessName',
      'category',
      'city',
      'state',
      'location',
      'minimumRating',
    ]);
    const options = pick(req.query, ['limit', 'page', 'sortBy', 'sortOrder']);
    const result = await this.serviceService.getBusinessOwnersByService(
      id,
      params,
      options,
    );

    return {
      message: 'Business owners fetched successfully',
      meta: result.meta,
      data: result.data,
    };
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update an owned service' })
  @ApiBearerAuth('access-token')
  @ApiConsumes('multipart/form-data')
  @UseGuards(AuthGuard('businessOwner', 'admin'), ActiveBusinessOwnerGuard)
  @UseInterceptors(FileInterceptor('logo', fileUpload.uploadConfig))
  @ApiParam({
    name: 'id',
    required: true,
    type: String,
    description: 'Service id',
  })
  @ApiBody({ type: UpdateServiceDto })
  @HttpCode(HttpStatus.OK)
  async updateOwnService(
    @Param('id') id: string,
    @Req() req: Request,
    @Body() updateServiceDto: UpdateServiceDto,
    @UploadedFile() logoFile?: Express.Multer.File,
  ) {
    const result = await this.serviceService.updateOwnService(
      id,
      req.user!.id,
      updateServiceDto,
      logoFile,
    );

    return {
      message: 'Service updated successfully',
      data: result,
    };
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete an owned service' })
  @ApiBearerAuth('access-token')
  @UseGuards(AuthGuard('businessOwner', 'admin'), ActiveBusinessOwnerGuard)
  @ApiParam({
    name: 'id',
    required: true,
    type: String,
    description: 'Service id',
  })
  @HttpCode(HttpStatus.OK)
  async deleteOwnService(@Param('id') id: string, @Req() req: Request) {
    const result = await this.serviceService.deleteOwnService(id, req.user!.id);

    return {
      message: 'Service deleted successfully',
      data: result,
    };
  }
}
