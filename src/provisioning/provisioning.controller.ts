import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Sse,
} from '@nestjs/common';
import { Observable, map, merge } from 'rxjs';
import { ProvisioningService } from './provisioning.service.js';
import { CreateProvisioningRequestDto } from './dto/create-provisioning-request.dto.js';

interface MessageEvent {
  data: string;
  type?: string;
}

@Controller('provisioning')
export class ProvisioningController {
  constructor(private readonly provisioningService: ProvisioningService) {}

  @Post()
  create(@Body() dto: CreateProvisioningRequestDto) {
    return this.provisioningService.create(dto);
  }

  @Get()
  findAll() {
    return this.provisioningService.findAll();
  }

  /**
   * Server-Sent Events endpoint for real-time provisioning updates.
   * Uses RxJS Observables to combine initial snapshot with live updates stream.
   * The $ suffix on variable names indicates they are Observable streams.
   */
  @Sse('events')
  events(): Observable<MessageEvent> {
    const snapshot$ = new Observable<MessageEvent>((subscriber) => {
      this.provisioningService
        .findAll()
        .then((all) => {
          subscriber.next({ type: 'snapshot', data: JSON.stringify(all) });
        })
        .catch((error) => {
          subscriber.error(error);
        });
    });

    const updates$ = this.provisioningService.updates$.pipe(
      map((request) => ({
        type: 'update',
        data: JSON.stringify(request),
      })),
    );

    return merge(snapshot$, updates$);
  }

  @Get(':id')
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    const request = await this.provisioningService.findOne(id);
    if (!request) {
      throw new NotFoundException(`Request ${id} not found`);
    }
    return request;
  }

  // TODO: Add DELETE endpoint to support request cancellation.
  // Should remove job from queue if QUEUED, or mark for cancellation if PROVISIONING.
}
