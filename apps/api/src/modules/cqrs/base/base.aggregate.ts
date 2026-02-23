import { AggregateRoot } from '@nestjs/cqrs';

export interface DomainEvent {
  readonly aggregateId: string;
  readonly eventType: string;
  readonly payload: Record<string, any>;
  readonly version: number;
  readonly timestamp: Date;
}

export abstract class BaseAggregate extends AggregateRoot {
  protected readonly aggregateId: string;
  private version: number = -1;

  constructor(aggregateId: string) {
    super();
    if (!aggregateId) throw new Error('Aggregate ID is required');
    this.aggregateId = aggregateId;
  }

  getId(): string {
    return this.aggregateId;
  }

  getVersion(): number {
    return this.version;
  }

  loadFromHistory(events: DomainEvent[]): void {
    if (events.length === 0) return;

    events.forEach(event => {
      // Handle wrapped events from EventStore
      // If event has a payload property that is also a DomainEvent, unwrap it
      const actualEvent = (event as any).payload && 
                         typeof (event as any).payload === 'object' &&
                         'aggregateId' in (event as any).payload &&
                         'eventType' in (event as any).payload 
                         ? (event as any).payload : event;
      
      // Validate event belongs to this aggregate
      if (actualEvent.aggregateId !== this.aggregateId) {
        throw new Error(
          `Event aggregate ID ${actualEvent.aggregateId} does not match current aggregate ID ${this.aggregateId}`,
        );
      }

      this.applyEvent(actualEvent, false);
      this.version = Math.max(this.version, actualEvent.version ?? this.version);
    });
  }

  getDomainEvents(): readonly DomainEvent[] {
    // Convert NestJS CQRS events to our DomainEvent interface
    const uncommittedEvents = super.getUncommittedEvents();
    const currentTimestamp = new Date();

    return uncommittedEvents.map((event: object, index: number) => {
      // Type guard to ensure event is a proper object
      if (!event || typeof event !== 'object') {
        throw new Error('Invalid event object');
      }

      const domainEvent: DomainEvent = {
        aggregateId: this.aggregateId,
        eventType: event.constructor.name,
        payload: { ...event },
        version: this.version + index + 1, // Each new event gets incremental version
        timestamp: currentTimestamp,
      };

      return domainEvent;
    });
  }

  markEventsAsCommitted(): void {
    const uncommittedEvents = this.getDomainEvents();
    if (uncommittedEvents.length > 0) {
      // Update version to the latest event version
      this.version = uncommittedEvents[uncommittedEvents.length - 1].version;
    }
    // Clear the uncommitted events from the base AggregateRoot
    this.commit();
  }

  protected emitEvent(eventType: string, payload: Record<string, unknown>): void {
    const timestamp = new Date();
    const enrichedPayload: Record<string, unknown> = {
      ...payload,
      aggregateId: this.aggregateId,
      timestamp,
    };

    const event: DomainEvent = {
      aggregateId: this.aggregateId,
      eventType,
      payload: enrichedPayload,
      version: 0, // Will be set properly in getDomainEvents
      timestamp,
    };

    // Apply the event to update internal state
    this.applyEvent(event, true);

    // Track as uncommitted event for persistence
    // Create an object with constructor.name for eventType detection
    const eventObject = Object.assign(
      Object.create({ constructor: { name: eventType } }),
      enrichedPayload
    );
    this.apply(eventObject);
  }

  protected abstract applyEvent(event: DomainEvent, isNew: boolean): void;
}
