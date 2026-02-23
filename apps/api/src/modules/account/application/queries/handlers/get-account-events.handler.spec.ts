import { CqrsModule } from '@nestjs/cqrs';
import { Test, TestingModule } from '@nestjs/testing';
import { EventStoreService } from '../../../../cqrs/services/event-store.service';
import { GetAccountEventsQuery } from '../../queries/account.queries';
import { GetAccountEventsHandler } from './get-account-events.handler';

describe('GetAccountEventsHandler', () => {
  let module: TestingModule;
  let handler: GetAccountEventsHandler;
  let eventStoreService: EventStoreService;
  let eventStoreInstance: any;

  beforeEach(async () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const EventStore = require('eventstore');
    eventStoreInstance = new EventStore({ type: 'inmemory' });

    await new Promise<void>((resolve, reject) => {
      eventStoreInstance.init((err?: Error) => (err ? reject(err) : resolve()));
    });

    module = await Test.createTestingModule({
      imports: [CqrsModule],
      providers: [
        GetAccountEventsHandler,
        EventStoreService,
        {
          provide: 'EVENT_STORE',
          useValue: Promise.resolve(eventStoreInstance),
        },
      ],
    }).compile();

    handler = module.get<GetAccountEventsHandler>(GetAccountEventsHandler);
    eventStoreService = module.get<EventStoreService>(EventStoreService);
  });

  afterEach(async () => {
    await module.close();
  });

  describe('execute', () => {
    it('should return all events for an account', async () => {
      // Arrange
      const accountId = 'test-account-123';
      
      const events = [
        {
          aggregateId: accountId,
          eventType: 'CoinsAdded',
          payload: {
            aggregateId: accountId,
            accountId,
            amount: 100,
            previousBalance: 0,
            newBalance: 100,
            timestamp: new Date('2024-01-01'),
          },
          version: 0,
          timestamp: new Date('2024-01-01'),
        },
        {
          aggregateId: accountId,
          eventType: 'CoinsDeducted',
          payload: {
            aggregateId: accountId,
            accountId,
            amount: 30,
            previousBalance: 100,
            newBalance: 70,
            timestamp: new Date('2024-01-02'),
          },
          version: 1,
          timestamp: new Date('2024-01-02'),
        },
      ];
      
      await eventStoreService.saveEvents(accountId, events);
      
      const query = new GetAccountEventsQuery(accountId);

      // Act
      const result = await handler.execute(query);

      // Assert
      expect(result.accountId).toBe(accountId);
      expect(result.events).toHaveLength(2);
      expect(result.events[0].payload.eventType).toBe('CoinsAdded');
      expect(result.events[1].payload.eventType).toBe('CoinsDeducted');
    });

    it('should return empty array for non-existent account', async () => {
      // Arrange
      const accountId = 'non-existent-account';
      const query = new GetAccountEventsQuery(accountId);

      // Act
      const result = await handler.execute(query);

      // Assert
      expect(result).toEqual({
        accountId,
        events: [],
      });
    });

    it('should return single event for new account', async () => {
      // Arrange
      const accountId = 'new-account-456';
      
      const events = [
        {
          aggregateId: accountId,
          eventType: 'CoinsAdded',
          payload: {
            aggregateId: accountId,
            accountId,
            amount: 50,
            previousBalance: 0,
            newBalance: 50,
            timestamp: new Date('2024-01-01'),
          },
          version: 0,
          timestamp: new Date('2024-01-01'),
        },
      ];
      
      await eventStoreService.saveEvents(accountId, events);
      
      const query = new GetAccountEventsQuery(accountId);

      // Act
      const result = await handler.execute(query);

      // Assert
      expect(result.accountId).toBe(accountId);
      expect(result.events).toHaveLength(1);
      expect(result.events[0].payload.eventType).toBe('CoinsAdded');
    });

    it('should return all event types correctly', async () => {
      // Arrange
      const accountId = 'account-all-events';
      
      const events = [
        {
          aggregateId: accountId,
          eventType: 'CoinsAdded',
          payload: {
            aggregateId: accountId,
            accountId,
            amount: 200,
            previousBalance: 0,
            newBalance: 200,
            timestamp: new Date('2024-01-01'),
          },
          version: 0,
          timestamp: new Date('2024-01-01'),
        },
        {
          aggregateId: accountId,
          eventType: 'CoinsDeducted',
          payload: {
            aggregateId: accountId,
            accountId,
            amount: 50,
            previousBalance: 200,
            newBalance: 150,
            timestamp: new Date('2024-01-02'),
          },
          version: 1,
          timestamp: new Date('2024-01-02'),
        },
        {
          aggregateId: accountId,
          eventType: 'CoinsTransferred',
          payload: {
            aggregateId: accountId,
            fromAccountId: accountId,
            toAccountId: 'recipient-account',
            amount: 30,
            previousBalance: 150,
            newBalance: 120,
            timestamp: new Date('2024-01-03'),
          },
          version: 3,
          timestamp: new Date('2024-01-03'),
        },
        {
          aggregateId: accountId,
          eventType: 'CoinsReceived',
          payload: {
            aggregateId: accountId,
            accountId,
            fromAccountId: 'sender-account',
            amount: 40,
            previousBalance: 120,
            newBalance: 160,
            timestamp: new Date('2024-01-04'),
          },
          version: 4,
          timestamp: new Date('2024-01-04'),
        },
      ];
      
      await eventStoreService.saveEvents(accountId, events);
      
      const query = new GetAccountEventsQuery(accountId);

      // Act
      const result = await handler.execute(query);

      // Assert
      expect(result.events).toHaveLength(4);
      expect(result.events[0].payload.eventType).toBe('CoinsAdded');
      expect(result.events[1].payload.eventType).toBe('CoinsDeducted');
      expect(result.events[2].payload.eventType).toBe('CoinsTransferred');
      expect(result.events[3].payload.eventType).toBe('CoinsReceived');
    });

    it('should preserve event order and versions', async () => {
      // Arrange
      const accountId = 'account-ordered';
      
      const events = [
        {
          aggregateId: accountId,
          eventType: 'CoinsAdded',
          payload: {
            aggregateId: accountId,
            accountId,
            amount: 100,
            previousBalance: 0,
            newBalance: 100,
            timestamp: new Date('2024-01-01T10:00:00'),
          },
          version: 0,
          timestamp: new Date('2024-01-01T10:00:00'),
        },
        {
          aggregateId: accountId,
          eventType: 'CoinsAdded',
          payload: {
            aggregateId: accountId,
            accountId,
            amount: 50,
            previousBalance: 100,
            newBalance: 150,
            timestamp: new Date('2024-01-01T11:00:00'),
          },
          version: 1,
          timestamp: new Date('2024-01-01T11:00:00'),
        },
        {
          aggregateId: accountId,
          eventType: 'CoinsDeducted',
          payload: {
            aggregateId: accountId,
            accountId,
            amount: 25,
            previousBalance: 150,
            newBalance: 125,
            timestamp: new Date('2024-01-01T12:00:00'),
          },
          version: 2,
          timestamp: new Date('2024-01-01T12:00:00'),
        },
      ];
      
      await eventStoreService.saveEvents(accountId, events);
      
      const query = new GetAccountEventsQuery(accountId);

      // Act
      const result = await handler.execute(query);

      // Assert
      expect(result.events).toHaveLength(3);
      expect(result.events[0].payload.version).toBe(0);
      expect(result.events[1].payload.version).toBe(1);
      expect(result.events[2].payload.version).toBe(2);
      expect(result.events[0].payload.timestamp).toEqual(new Date('2024-01-01T10:00:00'));
      expect(result.events[1].payload.timestamp).toEqual(new Date('2024-01-01T11:00:00'));
      expect(result.events[2].payload.timestamp).toEqual(new Date('2024-01-01T12:00:00'));
    });

    it('should return events with complex payloads', async () => {
      // Arrange
      const accountId = 'account-complex';
      
      const events: any[] = [
        {
          aggregateId: accountId,
          eventType: 'CoinsTransferred',
          payload: {
            aggregateId: accountId,
            fromAccountId: accountId,
            toAccountId: 'recipient-123',
            amount: 75,
            previousBalance: 200,
            newBalance: 125,
            timestamp: new Date('2024-01-01'),
            metadata: {
              reason: 'payment',
              reference: 'INV-001',
            },
          },
          version: 0,
          timestamp: new Date('2024-01-01'),
        },
        {
          aggregateId: accountId,
          eventType: 'CoinsReceived',
          payload: {
            aggregateId: accountId,
            accountId,
            fromAccountId: 'sender-456',
            amount: 100,
            previousBalance: 125,
            newBalance: 225,
            timestamp: new Date('2024-01-02'),
            metadata: {
              reason: 'refund',
              reference: 'REF-001',
            },
          },
          version: 1,
          timestamp: new Date('2024-01-02'),
        },
      ];
      
      await eventStoreService.saveEvents(accountId, events);
      
      const query = new GetAccountEventsQuery(accountId);

      // Act
      const result = await handler.execute(query);

      // Assert
      expect(result.events).toHaveLength(2);
      expect(result.events[0].payload.payload).toHaveProperty('metadata');
      expect(result.events[1].payload.payload).toHaveProperty('metadata');
    });

    it('should handle large number of events', async () => {
      // Arrange
      const accountId = 'account-many-events';
      
      // Generate 50 events (reduced for performance)
      const events: any[] = [];
      for (let i = 0; i < 50; i++) {
        events.push({
          aggregateId: accountId,
          eventType: 'CoinsAdded',
          payload: {
            aggregateId: accountId,
            accountId,
            amount: 10,
            previousBalance: (i - 1) * 10,
            newBalance: i * 10,
            timestamp: new Date(`2024-01-${String(i).padStart(2, '0')}`),
          },
          version: i,
          timestamp: new Date(`2024-01-${String(i).padStart(2, '0')}`),
        });
      }
      
      await eventStoreService.saveEvents(accountId, events);
      
      const query = new GetAccountEventsQuery(accountId);

      // Act
      const result = await handler.execute(query);

      // Assert
      expect(result.events).toHaveLength(50);
      expect(result.events[0].payload.version).toBe(0);
      expect(result.events[49].payload.version).toBe(49);
    });

    it('should handle events with undefined or null fields gracefully', async () => {
      // Arrange
      const accountId = 'account-edge-cases';
      
      const events: any[] = [
        {
          aggregateId: accountId,
          eventType: 'CoinsAdded',
          payload: {
            aggregateId: accountId,
            accountId,
            amount: 100,
            previousBalance: 0,
            newBalance: 100,
            timestamp: new Date('2024-01-01'),
          },
          version: 0,
          timestamp: new Date('2024-01-01'),
        },
        {
          aggregateId: accountId,
          eventType: 'CustomEvent',
          payload: {
            aggregateId: accountId,
            accountId,
            customField: null,
            anotherField: undefined,
          },
          version: 1,
          timestamp: new Date('2024-01-02'),
        },
      ];
      
      await eventStoreService.saveEvents(accountId, events);
      
      const query = new GetAccountEventsQuery(accountId);

      // Act
      const result = await handler.execute(query);

      // Assert
      expect(result.events).toHaveLength(2);
      expect(result.events[1].payload.payload.customField).toBeNull();
      expect(result.events[1].payload.payload.anotherField).toBeUndefined();
    });

    it('should be registered as a query handler in NestJS', () => {
      // Assert
      expect(handler).toBeDefined();
      expect(handler).toBeInstanceOf(GetAccountEventsHandler);
    });

    it('should return the exact same events as saved in EventStore', async () => {
      // Arrange
      const accountId = 'account-exact';
      
      const events = [
        {
          aggregateId: accountId,
          eventType: 'CoinsAdded',
          payload: {
            aggregateId: accountId,
            accountId,
            amount: 123,
            previousBalance: 0,
            newBalance: 123,
            timestamp: new Date('2024-01-01T12:34:56'),
          },
          version: 0,
          timestamp: new Date('2024-01-01T12:34:56'),
        },
      ];
      
      await eventStoreService.saveEvents(accountId, events);
      
      const query = new GetAccountEventsQuery(accountId);

      // Act
      const result = await handler.execute(query);

      // Assert
      expect(result.accountId).toBe(accountId);
      expect(result.events).toHaveLength(1);
      expect(result.events[0].payload.payload.amount).toBe(123);
    });

    it('should handle mixed event operations correctly', async () => {
      // Arrange
      const accountId = 'account-mixed-ops';
      
      // First, save some events
      const initialEvents = [
        {
          aggregateId: accountId,
          eventType: 'CoinsAdded',
          payload: {
            aggregateId: accountId,
            accountId,
            amount: 500,
            previousBalance: 0,
            newBalance: 500,
            timestamp: new Date(),
          },
          version: 0,
          timestamp: new Date(),
        },
      ];
      
      await eventStoreService.saveEvents(accountId, initialEvents);
      
      // Then add more events
      const additionalEvents = [
        {
          aggregateId: accountId,
          eventType: 'CoinsDeducted',
          payload: {
            aggregateId: accountId,
            accountId,
            amount: 100,
            previousBalance: 500,
            newBalance: 400,
            timestamp: new Date(),
          },
          version: 1,
          timestamp: new Date(),
        },
        {
          aggregateId: accountId,
          eventType: 'CoinsTransferred',
          payload: {
            aggregateId: accountId,
            fromAccountId: accountId,
            toAccountId: 'recipient',
            amount: 50,
            previousBalance: 400,
            newBalance: 350,
            timestamp: new Date(),
          },
          version: 3,
          timestamp: new Date(),
        },
      ];
      
      await eventStoreService.saveEvents(accountId, additionalEvents);
      
      const query = new GetAccountEventsQuery(accountId);

      // Act
      const result = await handler.execute(query);

      // Assert
      expect(result.events).toHaveLength(3);
      expect(result.events[0].payload.eventType).toBe('CoinsAdded');
      expect(result.events[1].payload.eventType).toBe('CoinsDeducted');
      expect(result.events[2].payload.eventType).toBe('CoinsTransferred');
    });
  });
});