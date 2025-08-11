import { CqrsModule } from '@nestjs/cqrs';
import { Test, TestingModule } from '@nestjs/testing';
import { EventStoreService } from '../../../../cqrs/services/event-store.service';
import { AccountDomainEvent } from '../../../domain/account-events';
import { GetAccountEventsQuery } from '../../queries/account.queries';
import { GetAccountEventsHandler } from './get-account-events.handler';

describe('GetAccountEventsHandler', () => {
  let module: TestingModule;
  let handler: GetAccountEventsHandler;
  let eventStoreService: jest.Mocked<EventStoreService>;

  beforeEach(async () => {
    const mockEventStoreService = {
      getEvents: jest.fn(),
      saveEventsTransaction: jest.fn(),
      saveEvents: jest.fn(),
      getEventsByType: jest.fn(),
      getEventsByDateRange: jest.fn(),
      getAggregateVersion: jest.fn(),
      getAllAggregateIds: jest.fn(),
    };

    module = await Test.createTestingModule({
      imports: [CqrsModule],
      providers: [
        GetAccountEventsHandler,
        {
          provide: EventStoreService,
          useValue: mockEventStoreService,
        },
      ],
    }).compile();

    handler = module.get<GetAccountEventsHandler>(GetAccountEventsHandler);
    eventStoreService = module.get(EventStoreService) as jest.Mocked<EventStoreService>;
  });

  afterEach(async () => {
    jest.clearAllMocks();
    await module.close();
  });

  describe('execute', () => {
    it('should return all events for an account', async () => {
      // Arrange
      const accountId = 'test-account-123';
      const query = new GetAccountEventsQuery(accountId);

      const events: AccountDomainEvent[] = [
        {
          eventType: 'CoinsAdded',
          aggregateId: accountId,
          payload: {
            accountId,
            amount: 100,
            previousBalance: 0,
            newBalance: 100,
            timestamp: new Date('2024-01-01'),
          },
          version: 1,
          timestamp: new Date('2024-01-01'),
        },
        {
          eventType: 'CoinsDeducted',
          aggregateId: accountId,
          payload: {
            accountId,
            amount: 30,
            previousBalance: 100,
            newBalance: 70,
            timestamp: new Date('2024-01-02'),
          },
          version: 2,
          timestamp: new Date('2024-01-02'),
        },
      ];

      eventStoreService.getEvents.mockResolvedValue(events);

      // Act
      const result = await handler.execute(query);

      // Assert
      expect(eventStoreService.getEvents).toHaveBeenCalledWith(accountId);
      expect(result).toEqual({
        accountId,
        events,
      });
    });

    it('should return empty array for non-existent account', async () => {
      // Arrange
      const accountId = 'non-existent-account';
      const query = new GetAccountEventsQuery(accountId);

      eventStoreService.getEvents.mockResolvedValue([]);

      // Act
      const result = await handler.execute(query);

      // Assert
      expect(eventStoreService.getEvents).toHaveBeenCalledWith(accountId);
      expect(result).toEqual({
        accountId,
        events: [],
      });
    });

    it('should return single event for new account', async () => {
      // Arrange
      const accountId = 'new-account-456';
      const query = new GetAccountEventsQuery(accountId);

      const events: AccountDomainEvent[] = [
        {
          eventType: 'CoinsAdded',
          aggregateId: accountId,
          payload: {
            accountId,
            amount: 50,
            previousBalance: 0,
            newBalance: 50,
            timestamp: new Date('2024-01-01'),
          },
          version: 1,
          timestamp: new Date('2024-01-01'),
        },
      ];

      eventStoreService.getEvents.mockResolvedValue(events);

      // Act
      const result = await handler.execute(query);

      // Assert
      expect(result).toEqual({
        accountId,
        events,
      });
    });

    it('should return all event types correctly', async () => {
      // Arrange
      const accountId = 'account-all-events';
      const query = new GetAccountEventsQuery(accountId);

      const events: AccountDomainEvent[] = [
        {
          aggregateId: accountId,
          eventType: 'CoinsAdded',
          payload: {
            accountId,
            amount: 200,
            previousBalance: 0,
            newBalance: 200,
            timestamp: new Date('2024-01-01'),
          },
          version: 1,
          timestamp: new Date('2024-01-01'),
        },
        {
          aggregateId: accountId,
          eventType: 'CoinsDeducted',
          payload: {
            accountId,
            amount: 50,
            previousBalance: 200,
            newBalance: 150,
            timestamp: new Date('2024-01-02'),
          },
          version: 2,
          timestamp: new Date('2024-01-02'),
        },
        {
          aggregateId: accountId,
          eventType: 'CoinsTransferred',
          payload: {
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

      eventStoreService.getEvents.mockResolvedValue(events);

      // Act
      const result = await handler.execute(query);

      // Assert
      expect(result.events).toHaveLength(4);
      expect(result.events[0].eventType).toBe('CoinsAdded');
      expect(result.events[1].eventType).toBe('CoinsDeducted');
      expect(result.events[2].eventType).toBe('CoinsTransferred');
      expect(result.events[3].eventType).toBe('CoinsReceived');
      expect(result).toEqual({
        accountId,
        events,
      });
    });

    it('should preserve event order and versions', async () => {
      // Arrange
      const accountId = 'account-ordered';
      const query = new GetAccountEventsQuery(accountId);

      const events: AccountDomainEvent[] = [
        {
          aggregateId: accountId,
          eventType: 'CoinsAdded',
          payload: {
            accountId,
            amount: 100,
            previousBalance: 0,
            newBalance: 100,
            timestamp: new Date('2024-01-01T10:00:00'),
          },
          version: 1,
          timestamp: new Date('2024-01-01T10:00:00'),
        },
        {
          aggregateId: accountId,
          eventType: 'CoinsAdded',
          payload: {
            accountId,
            amount: 50,
            previousBalance: 100,
            newBalance: 150,
            timestamp: new Date('2024-01-01T11:00:00'),
          },
          version: 2,
          timestamp: new Date('2024-01-01T11:00:00'),
        },
        {
          aggregateId: accountId,
          eventType: 'CoinsDeducted',
          payload: {
            accountId,
            amount: 25,
            previousBalance: 150,
            newBalance: 125,
            timestamp: new Date('2024-01-01T12:00:00'),
          },
          version: 3,
          timestamp: new Date('2024-01-01T12:00:00'),
        },
      ];

      eventStoreService.getEvents.mockResolvedValue(events);

      // Act
      const result = await handler.execute(query);

      // Assert
      expect(result.events).toHaveLength(3);
      expect(result.events[0].version).toBe(1);
      expect(result.events[1].version).toBe(2);
      expect(result.events[2].version).toBe(3);
      expect(result.events[0].timestamp).toEqual(new Date('2024-01-01T10:00:00'));
      expect(result.events[1].timestamp).toEqual(new Date('2024-01-01T11:00:00'));
      expect(result.events[2].timestamp).toEqual(new Date('2024-01-01T12:00:00'));
    });

    it('should return events with complex payloads', async () => {
      // Arrange
      const accountId = 'account-complex';
      const query = new GetAccountEventsQuery(accountId);

      const events: any[] = [
        {
          aggregateId: accountId,
          eventType: 'CoinsTransferred',
          payload: {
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
          version: 1,
          timestamp: new Date('2024-01-01'),
        },
        {
          aggregateId: accountId,
          eventType: 'CoinsReceived',
          payload: {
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
          version: 2,
          timestamp: new Date('2024-01-02'),
        },
      ];

      eventStoreService.getEvents.mockResolvedValue(events);

      // Act
      const result = await handler.execute(query);

      // Assert
      expect(result.events).toHaveLength(2);
      expect(result.events[0].payload).toHaveProperty('metadata');
      expect(result.events[1].payload).toHaveProperty('metadata');
      expect(result).toEqual({
        accountId,
        events,
      });
    });

    it('should propagate EventStore errors', async () => {
      // Arrange
      const accountId = 'account-error';
      const query = new GetAccountEventsQuery(accountId);
      const error = new Error('EventStore connection failed');

      eventStoreService.getEvents.mockRejectedValue(error);

      // Act & Assert
      await expect(handler.execute(query)).rejects.toThrow('EventStore connection failed');
    });

    it('should handle large number of events', async () => {
      // Arrange
      const accountId = 'account-many-events';
      const query = new GetAccountEventsQuery(accountId);

      // Generate 1000 events
      const events: AccountDomainEvent[] = [];
      for (let i = 1; i <= 1000; i++) {
        events.push({
          aggregateId: accountId,
          eventType: 'CoinsAdded',
          payload: {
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

      eventStoreService.getEvents.mockResolvedValue(events);

      // Act
      const result = await handler.execute(query);

      // Assert
      expect(result.events).toHaveLength(1000);
      expect(result.events[0].version).toBe(1);
      expect(result.events[999].version).toBe(1000);
      expect(result).toEqual({
        accountId,
        events,
      });
    });

    it('should handle events with undefined or null fields gracefully', async () => {
      // Arrange
      const accountId = 'account-edge-cases';
      const query = new GetAccountEventsQuery(accountId);

      const events: any[] = [
        {
          aggregateId: accountId,
          eventType: 'CoinsAdded',
          payload: {
            accountId,
            amount: 100,
            previousBalance: 0,
            newBalance: 100,
            timestamp: new Date('2024-01-01'),
          },
          version: 1,
          timestamp: new Date('2024-01-01'),
        },
        {
          aggregateId: accountId,
          eventType: 'CustomEvent',
          payload: {
            accountId,
            customField: null,
            anotherField: undefined,
          },
          version: 2,
          timestamp: new Date('2024-01-02'),
        },
      ];

      eventStoreService.getEvents.mockResolvedValue(events);

      // Act
      const result = await handler.execute(query);

      // Assert
      expect(result.events).toHaveLength(2);
      expect(result.events[1].payload.customField).toBeNull();
      expect(result.events[1].payload.anotherField).toBeUndefined();
    });

    it('should be registered as a query handler in NestJS', () => {
      // Assert
      expect(handler).toBeDefined();
      expect(handler).toBeInstanceOf(GetAccountEventsHandler);
    });

    it('should return the exact same events as received from EventStore', async () => {
      // Arrange
      const accountId = 'account-exact';
      const query = new GetAccountEventsQuery(accountId);

      const events: AccountDomainEvent[] = [
        {
          aggregateId: accountId,
          eventType: 'CoinsAdded',
          payload: {
            accountId,
            amount: 123,
            previousBalance: 0,
            newBalance: 123,
            timestamp: new Date('2024-01-01T12:34:56'),
          },
          version: 1,
          timestamp: new Date('2024-01-01T12:34:56'),
        },
      ];

      eventStoreService.getEvents.mockResolvedValue(events);

      // Act
      const result = await handler.execute(query);

      // Assert
      expect(result.accountId).toBe(accountId);
      expect(result.events).toBe(events); // Should be the exact same reference
      expect(result.events).toEqual(events);
    });
  });
});