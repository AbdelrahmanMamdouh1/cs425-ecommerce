import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { FilterQuery, Model, SortOrder, Types } from 'mongoose';
import { CategoriesService } from '../categories/categories.service';
import { slugify } from '../shared-in-service/utils/slugify';
import { CreateProductDto } from './dto/create-product.dto';
import { ProductStatusFilter } from './dto/admin-query-products.dto';
import { QueryProductsDto } from './dto/query-products.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { Product, ProductDocument } from './schemas/product.schema';

export interface BatchProduct {
  id: string;
  name: string;
  price: number;
  image: string | null;
  isActive: boolean;
}

@Injectable()
export class ProductsService {
  constructor(
    @InjectModel(Product.name) private readonly products: Model<ProductDocument>,
    private readonly categories: CategoriesService,
  ) {}

  /**
   * Search: text, category slug, price range, sort, pagination.
   * Public callers always get active products only; the admin list (GET /products/admin) passes "all" or "inactive".
   */
  async findAll(query: QueryProductsDto, status: ProductStatusFilter = 'active') {
    const filter: FilterQuery<ProductDocument> = {};
    if (status !== 'all') filter.isActive = status === 'active';

    if (query.search?.trim()) {
      filter.$text = { $search: query.search.trim() };
    }
    if (query.category) {
      const category = await this.categories.findBySlug(query.category);
      if (!category) return { items: [], total: 0, page: query.page, limit: query.limit };
      filter.categoryId = category._id;
    }
    if (query.minPrice !== undefined || query.maxPrice !== undefined) {
      const price: { $gte?: number; $lte?: number } = {};
      if (query.minPrice !== undefined) price.$gte = query.minPrice;
      if (query.maxPrice !== undefined) price.$lte = query.maxPrice;
      filter.price = price;
    }

    let sort: Record<string, SortOrder | { $meta: 'textScore' }>;
    if (query.sort === 'price_asc') sort = { price: 1 };
    else if (query.sort === 'price_desc') sort = { price: -1 };
    else if (filter.$text) sort = { score: { $meta: 'textScore' } }; // best match first
    else sort = { createdAt: -1 };

    const projection = filter.$text ? { score: { $meta: 'textScore' } } : {};
    const [items, total] = await Promise.all([
      this.products
        .find(filter, projection)
        .sort(sort as any)
        .skip((query.page - 1) * query.limit)
        .limit(query.limit),
      this.products.countDocuments(filter),
    ]);
    return { items, total, page: query.page, limit: query.limit };
  }

  /** Contract C1: returns inactive products too (consumers decide what to do with isActive:false). */
  async findById(id: string) {
    const product = await this.products.findById(id);
    if (!product) throw new NotFoundException('Product not found');
    return product;
  }

  async create(dto: CreateProductDto) {
    await this.assertCategoryExists(dto.categoryId);
    return this.products.create({
      name: dto.name,
      slug: await this.uniqueSlug(dto.name),
      description: dto.description ?? '',
      price: dto.price,
      categoryId: new Types.ObjectId(dto.categoryId),
      images: dto.images ?? [],
      isActive: true,
    });
  }

  async update(id: string, dto: UpdateProductDto) {
    const product = await this.findById(id);
    if (dto.categoryId) await this.assertCategoryExists(dto.categoryId);
    if (dto.name && dto.name !== product.name) {
      product.slug = await this.uniqueSlug(dto.name, product._id);
    }
    if (dto.name !== undefined) product.name = dto.name;
    if (dto.description !== undefined) product.description = dto.description;
    if (dto.price !== undefined) product.price = dto.price;
    if (dto.categoryId !== undefined) product.categoryId = new Types.ObjectId(dto.categoryId);
    if (dto.images !== undefined) product.images = dto.images;
    if (dto.isActive !== undefined) product.isActive = dto.isActive;
    return product.save();
  }

  /** Soft delete: the product stays in the database (orders/carts still reference it). */
  async softDelete(id: string): Promise<void> {
    const result = await this.products.updateOne({ _id: id }, { $set: { isActive: false } });
    if (result.matchedCount === 0) throw new NotFoundException('Product not found');
  }

  /** Contract C2: many products in one call; unknown ids are simply skipped. */
  async batch(ids: string[]): Promise<BatchProduct[]> {
    const unique = [...new Set(ids)];
    const found = await this.products.find({ _id: { $in: unique } });
    return found.map((p) => ({
      id: p._id.toString(),
      name: p.name,
      price: p.price,
      image: p.images[0] ?? null,
      isActive: p.isActive,
    }));
  }

  /**
   * Used by the seed script. Finds the demo product by its slug — or by the slug of its old name ("formerly"), so a
   * renamed demo product keeps its id (stock, reviews, orders stay linked) — and refreshes it; otherwise creates it.
   */
  async upsertForSeed(data: {
    name: string;
    description: string;
    price: number;
    categoryId: Types.ObjectId;
    images: string[];
    formerly?: string;
  }) {
    const { formerly, ...fields } = data;
    const slug = slugify(fields.name);
    const slugs = formerly ? [slug, slugify(formerly)] : [slug];
    const existing = await this.products.findOne({ slug: { $in: slugs } });
    if (existing) {
      existing.set({ ...fields, slug });
      return existing.save();
    }
    return this.products.create({ ...fields, slug, isActive: true });
  }

  async uniqueSlug(name: string, excludeId?: Types.ObjectId): Promise<string> {
    const base = slugify(name);
    for (let i = 1; i <= 20; i++) {
      const candidate = i === 1 ? base : `${base}-${i}`;
      const filter: FilterQuery<ProductDocument> = { slug: candidate };
      if (excludeId) filter._id = { $ne: excludeId };
      if (!(await this.products.exists(filter))) return candidate;
    }
    throw new ConflictException('Could not generate a unique slug for this product name');
  }

  private async assertCategoryExists(categoryId: string): Promise<void> {
    if (!(await this.categories.findById(categoryId))) {
      throw new BadRequestException('Category not found');
    }
  }
}
