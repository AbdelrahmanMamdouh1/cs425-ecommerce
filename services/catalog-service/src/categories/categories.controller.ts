import { Body, Controller, Get, Post, UseGuards, UseInterceptors } from '@nestjs/common';
import { JwtAuthGuard } from '../common/auth/jwt-auth.guard';
import { Roles } from '../shared-in-service/guards/roles.decorator';
import { RolesGuard } from '../shared-in-service/guards/roles.guard';
import { CacheControlInterceptor } from '../shared-in-service/interceptors/cache-control.interceptor';
import { CategoriesService } from './categories.service';
import { CreateCategoryDto } from './dto/create-category.dto';

@Controller('categories')
@UseInterceptors(CacheControlInterceptor)
export class CategoriesController {
  constructor(private readonly categories: CategoriesService) {}

  /** GET /categories — public list (used by the SSG /categories page). */
  @Get()
  findAll() {
    return this.categories.findAll();
  }

  /** POST /categories — admin only. 409 if the name already exists. */
  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  create(@Body() dto: CreateCategoryDto) {
    return this.categories.create(dto);
  }
}
