import 'reflect-metadata';
import {
  Catch,
  Controller,
  Get,
  Inject,
  Injectable,
  Module,
  Query,
  UseFilters,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import type { Response } from 'express';
import { NoResultError, QueryBuilder, QueryInputError } from 'query-builder-prisma';
import { prisma } from '../prisma';
import { toErrorResponse } from '../validation';

// #region service
interface ListUsersDto {
  q?: string;
  sort?: string;
  page?: string;
  limit?: string;
}

@Injectable()
export class UsersService {
  // In your app: constructor(private readonly prisma: PrismaService) {}
  private readonly prisma = prisma;

  // The service is a singleton. The builder is not: create one per call.
  list(dto: ListUsersDto) {
    return new QueryBuilder(this.prisma.user, { dialect: 'postgresql', strictNumbers: true })
      .search({ searchText: dto.q, fields: ['email', 'name'] })
      .sortBy({ sortBy: dto.sort, allowed: ['createdAt', 'email'] })
      .paginate({ page: dto.page, limit: dto.limit })
      .omit({ passwordHash: true })
      .executeWithMeta();
  }
}
// #endregion service

// #region filter
@Catch(QueryInputError, NoResultError)
export class QueryErrorFilter implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost) {
    const { status, body } = toErrorResponse(error);
    host.switchToHttp().getResponse<Response>().status(status).json(body);
  }
}

@Controller('users')
@UseFilters(QueryErrorFilter)
export class UsersController {
  constructor(@Inject(UsersService) private readonly users: UsersService) {}

  @Get()
  async list(@Query() dto: ListUsersDto) {
    return this.users.list(dto);
  }
}
// #endregion filter

@Module({ controllers: [UsersController], providers: [UsersService] })
export class UsersModule {}
