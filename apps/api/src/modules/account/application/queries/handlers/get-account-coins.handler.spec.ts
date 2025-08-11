import { CqrsModule } from '@nestjs/cqrs';
import { Test, TestingModule } from '@nestjs/testing';
import { EventStoreService } from '../../../../cqrs/services/event-store.service';
import { AccountDomainEvent } from '../../../domain/account-events';
import { GetAccountCoinsQuery } from '../../queries/account.queries';
import { GetAccountCoinsHandler } from './get-account-coins.handler';

describe('GetAccountCoinsHandler', () => {
  let module: TestingModule;
  let handler: GetAccountCoinsHandler;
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
        GetAccountCoinsHandler,
        {
          provide: EventStoreService,
          useValue: mockEventStoreService,
        },
      ],
    }).compile();

    handler = module.get<GetAccountCoinsHandler>(GetAccountCoinsHandler);
    eventStoreService = module.get(EventStoreService) as jest.Mocked<EventStoreService>;
  });

  afterEach(async () => {
    jest.clearAllMocks();
    await module.close();
  });

  describe('execute', () => {
    it('should return current coins balance for an account with single CoinsAdded event', async () => {
      // Arrange
      const accountId = 'test-account-123';
      const query = new GetAccountCoinsQuery(accountId);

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
      ];

      eventStoreService.getEvents.mockResolvedValue(events);

      // Act
      const result = await handler.execute(query);

      // Assert
      expect(eventStoreService.getEvents).toHaveBeenCalledWith(accountId);
      expect(result).toEqual({
        accountId,
        coins: 100,
      });
    });

    it('should return zero coins for a non-existent account', async () => {
      // Arrange
      const accountId = 'non-existent-account';
      const query = new GetAccountCoinsQuery(accountId);

      eventStoreService.getEvents.mockResolvedValue([]);

      // Act
      const result = await handler.execute(query);

      // Assert
      expect(eventStoreService.getEvents).toHaveBeenCalledWith(accountId);
      expect(result).toEqual({
        accountId,
        coins: 0,
      });
    });

    it('should calculate balance correctly with multiple CoinsAdded events', async () => {
      // Arrange
      const accountId = 'account-multiple-adds';
      const query = new GetAccountCoinsQuery(accountId);

      const events: AccountDomainEvent[] = [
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
          eventType: 'CoinsAdded',
          payload: {
            accountId,
            amount: 50,
            previousBalance: 100,
            newBalance: 150,
            timestamp: new Date('2024-01-02'),
          },
          version: 2,
          timestamp: new Date('2024-01-02'),
        },
        {
          aggregateId: accountId,
          eventType: 'CoinsAdded',
          payload: {
            accountId,
            amount: 25,
            previousBalance: 150,
            newBalance: 175,
            timestamp: new Date('2024-01-03'),
          },
          version: 3,
          timestamp: new Date('2024-01-03'),
        },
      ];

      eventStoreService.getEvents.mockResolvedValue(events);

      // Act
      const result = await handler.execute(query);

      // Assert
      expect(result).toEqual({
        accountId,
        coins: 175,
      });
    });

    it('should calculate balance correctly with CoinsDeducted events', async () => {
      // Arrange
      const accountId = 'account-with-deductions';
      const query = new GetAccountCoinsQuery(accountId);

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
          eventType: 'CoinsDeducted',
          payload: {
            accountId,
            amount: 30,
            previousBalance: 150,
            newBalance: 120,
            timestamp: new Date('2024-01-03'),
          },
          version: 3,
          timestamp: new Date('2024-01-03'),
        },
      ];

      eventStoreService.getEvents.mockResolvedValue(events);

      // Act
      const result = await handler.execute(query);

      // Assert
      expect(result).toEqual({
        accountId,
        coins: 120,
      });
    });

    it('should calculate balance correctly with CoinsTransferred events', async () => {
      // Arrange
      const accountId = 'account-with-transfers';
      const query = new GetAccountCoinsQuery(accountId);

      const events: AccountDomainEvent[] = [
        {
          aggregateId: accountId,
          eventType: 'CoinsAdded',
          payload: {
            accountId,
            amount: 300,
            previousBalance: 0,
            newBalance: 300,
            timestamp: new Date('2024-01-01'),
          },
          version: 1,
          timestamp: new Date('2024-01-01'),
        },
        {
          aggregateId: accountId,
          eventType: 'CoinsTransferred',
          payload: {
            fromAccountId: accountId,
            toAccountId: 'other-account',
            amount: 75,
            previousBalance: 300,
            newBalance: 225,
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
      expect(result).toEqual({
        accountId,
        coins: 225,
      });
    });

    it('should calculate balance correctly with CoinsReceived events', async () => {
      // Arrange
      const accountId = 'account-with-received';
      const query = new GetAccountCoinsQuery(accountId);

      const events: AccountDomainEvent[] = [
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
          eventType: 'CoinsReceived',
          payload: {
            accountId,
            fromAccountId: 'sender-account',
            amount: 50,
            previousBalance: 100,
            newBalance: 150,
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
      expect(result).toEqual({
        accountId,
        coins: 150,
      });
    });

    it('should calculate balance correctly with mixed event types', async () => {
      // Arrange
      const accountId = 'account-mixed-events';
      const query = new GetAccountCoinsQuery(accountId);

      const events: AccountDomainEvent[] = [
        {
          aggregateId: accountId,
          eventType: 'CoinsAdded',
          payload: {
            accountId,
            amount: 500,
            previousBalance: 0,
            newBalance: 500,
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
            amount: 100,
            previousBalance: 500,
            newBalance: 400,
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
            amount: 50,
            previousBalance: 400,
            newBalance: 350,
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
            amount: 75,
            previousBalance: 350,
            newBalance: 425,
            timestamp: new Date('2024-01-04'),
          },
          version: 4,
          timestamp: new Date('2024-01-04'),
        },
        {
          aggregateId: accountId,
          eventType: 'CoinsAdded',
          payload: {
            accountId,
            amount: 25,
            previousBalance: 425,
            newBalance: 450,
            timestamp: new Date('2024-01-05'),
          },
          version: 5,
          timestamp: new Date('2024-01-05'),
        },
      ];

      eventStoreService.getEvents.mockResolvedValue(events);

      // Act
      const result = await handler.execute(query);

      // Assert
      expect(result).toEqual({
        accountId,
        coins: 450,
      });
    });

    it('should propagate EventStore errors', async () => {
      // Arrange
      const accountId = 'account-error';
      const query = new GetAccountCoinsQuery(accountId);
      const error = new Error('EventStore connection failed');

      eventStoreService.getEvents.mockRejectedValue(error);

      // Act & Assert
      await expect(handler.execute(query)).rejects.toThrow('EventStore connection failed');
    });

    it('should handle events with missing or null values gracefully', async () => {
      // Arrange
      const accountId = 'account-edge-case';
      const query = new GetAccountCoinsQuery(accountId);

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
          eventType: 'UnknownEvent', // Unknown event type
          payload: {
            accountId,
            someField: 'someValue',
          },
          version: 2,
          timestamp: new Date('2024-01-02'),
        },
      ];

      eventStoreService.getEvents.mockResolvedValue(events);

      // Act
      const result = await handler.execute(query);

      // Assert
      expect(result).toEqual({
        accountId,
        coins: 100, // Should maintain balance from last known event
      });
    });

    it('should handle large number of events efficiently', async () => {
      // Arrange
      const accountId = 'account-many-events';
      const query = new GetAccountCoinsQuery(accountId);

      // Generate 1000 events
      const events: AccountDomainEvent[] = [];
      let balance = 0;
      
      for (let i = 1; i <= 1000; i++) {
        const amount = 10;
        const previousBalance = balance;
        balance += amount;
        
        events.push({
          aggregateId: accountId,
          eventType: 'CoinsAdded',
          payload: {
            accountId,
            amount,
            previousBalance,
            newBalance: balance,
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
      expect(result).toEqual({
        accountId,
        coins: 10000, // 1000 events * 10 coins each
      });
    });

    it('should be registered as a query handler in NestJS', () => {
      // Assert
      expect(handler).toBeDefined();
      expect(handler).toBeInstanceOf(GetAccountCoinsHandler);
    });
  });
});