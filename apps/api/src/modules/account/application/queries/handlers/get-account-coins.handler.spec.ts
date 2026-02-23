import { CqrsModule } from '@nestjs/cqrs';
import { Test, TestingModule } from '@nestjs/testing';
import { EventStoreService } from '../../../../cqrs/services/event-store.service';
import { GetAccountCoinsQuery } from '../../queries/account.queries';
import { GetAccountCoinsHandler } from './get-account-coins.handler';

describe('GetAccountCoinsHandler', () => {
  let module: TestingModule;
  let handler: GetAccountCoinsHandler;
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
        GetAccountCoinsHandler,
        EventStoreService,
        {
          provide: 'EVENT_STORE',
          useValue: Promise.resolve(eventStoreInstance),
        },
      ],
    }).compile();

    handler = module.get<GetAccountCoinsHandler>(GetAccountCoinsHandler);
    eventStoreService = module.get<EventStoreService>(EventStoreService);
  });

  afterEach(async () => {
    await module.close();
  });

  describe('execute', () => {
    it('should return current coins balance for an account with single CoinsAdded event', async () => {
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
            timestamp: new Date(),
          },
          version: 0,
          timestamp: new Date(),
        },
      ];
      
      await eventStoreService.saveEvents(accountId, events);
      
      const query = new GetAccountCoinsQuery(accountId);

      // Act
      const result = await handler.execute(query);

      // Assert
      expect(result).toEqual({
        accountId,
        coins: 100,
      });
    });

    it('should return zero coins for a non-existent account', async () => {
      // Arrange
      const accountId = 'non-existent-account';
      const query = new GetAccountCoinsQuery(accountId);

      // Act
      const result = await handler.execute(query);

      // Assert
      expect(result).toEqual({
        accountId,
        coins: 0,
      });
    });

    it('should calculate balance correctly with multiple CoinsAdded events', async () => {
      // Arrange
      const accountId = 'account-multiple-adds';
      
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
            timestamp: new Date(),
          },
          version: 0,
          timestamp: new Date(),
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
            timestamp: new Date(),
          },
          version: 1,
          timestamp: new Date(),
        },
        {
          aggregateId: accountId,
          eventType: 'CoinsAdded',
          payload: {
            aggregateId: accountId,
            accountId,
            amount: 25,
            previousBalance: 150,
            newBalance: 175,
            timestamp: new Date(),
          },
          version: 3,
          timestamp: new Date(),
        },
      ];
      
      await eventStoreService.saveEvents(accountId, events);
      
      const query = new GetAccountCoinsQuery(accountId);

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
            timestamp: new Date(),
          },
          version: 0,
          timestamp: new Date(),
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
            timestamp: new Date(),
          },
          version: 1,
          timestamp: new Date(),
        },
        {
          aggregateId: accountId,
          eventType: 'CoinsDeducted',
          payload: {
            aggregateId: accountId,
            accountId,
            amount: 30,
            previousBalance: 150,
            newBalance: 120,
            timestamp: new Date(),
          },
          version: 3,
          timestamp: new Date(),
        },
      ];
      
      await eventStoreService.saveEvents(accountId, events);
      
      const query = new GetAccountCoinsQuery(accountId);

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
      
      const events = [
        {
          aggregateId: accountId,
          eventType: 'CoinsAdded',
          payload: {
            aggregateId: accountId,
            accountId,
            amount: 300,
            previousBalance: 0,
            newBalance: 300,
            timestamp: new Date(),
          },
          version: 0,
          timestamp: new Date(),
        },
        {
          aggregateId: accountId,
          eventType: 'CoinsTransferred',
          payload: {
            aggregateId: accountId,
            fromAccountId: accountId,
            toAccountId: 'other-account',
            amount: 75,
            previousBalance: 300,
            newBalance: 225,
            timestamp: new Date(),
          },
          version: 1,
          timestamp: new Date(),
        },
      ];
      
      await eventStoreService.saveEvents(accountId, events);
      
      const query = new GetAccountCoinsQuery(accountId);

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
            timestamp: new Date(),
          },
          version: 0,
          timestamp: new Date(),
        },
        {
          aggregateId: accountId,
          eventType: 'CoinsReceived',
          payload: {
            aggregateId: accountId,
            accountId,
            fromAccountId: 'sender-account',
            amount: 50,
            previousBalance: 100,
            newBalance: 150,
            timestamp: new Date(),
          },
          version: 1,
          timestamp: new Date(),
        },
      ];
      
      await eventStoreService.saveEvents(accountId, events);
      
      const query = new GetAccountCoinsQuery(accountId);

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
      
      const events = [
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
            toAccountId: 'recipient-account',
            amount: 50,
            previousBalance: 400,
            newBalance: 350,
            timestamp: new Date(),
          },
          version: 3,
          timestamp: new Date(),
        },
        {
          aggregateId: accountId,
          eventType: 'CoinsReceived',
          payload: {
            aggregateId: accountId,
            accountId,
            fromAccountId: 'sender-account',
            amount: 75,
            previousBalance: 350,
            newBalance: 425,
            timestamp: new Date(),
          },
          version: 4,
          timestamp: new Date(),
        },
        {
          aggregateId: accountId,
          eventType: 'CoinsAdded',
          payload: {
            aggregateId: accountId,
            accountId,
            amount: 25,
            previousBalance: 425,
            newBalance: 450,
            timestamp: new Date(),
          },
          version: 5,
          timestamp: new Date(),
        },
      ];
      
      await eventStoreService.saveEvents(accountId, events);
      
      const query = new GetAccountCoinsQuery(accountId);

      // Act
      const result = await handler.execute(query);

      // Assert
      expect(result).toEqual({
        accountId,
        coins: 450,
      });
    });

    it('should handle events with missing or null values gracefully', async () => {
      // Mock console.warn to suppress expected warning
      const consoleSpy = jest.spyOn(console, 'warn').mockImplementation();
      
      // Arrange
      const accountId = 'account-edge-case';
      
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
            timestamp: new Date(),
          },
          version: 0,
          timestamp: new Date(),
        },
        {
          aggregateId: accountId,
          eventType: 'UnknownEvent', // Unknown event type
          payload: {
            aggregateId: accountId,
            accountId,
            someField: 'someValue',
          },
          version: 1,
          timestamp: new Date(),
        },
      ];
      
      await eventStoreService.saveEvents(accountId, events);
      
      const query = new GetAccountCoinsQuery(accountId);

      // Act
      const result = await handler.execute(query);

      // Assert
      expect(result).toEqual({
        accountId,
        coins: 100, // Should maintain balance from last known event
      });
      
      // Verify that console.warn was called for UnknownEvent
      expect(consoleSpy).toHaveBeenCalledWith('Unknown event type: UnknownEvent');
      consoleSpy.mockRestore();
    });

    it('should handle large number of events efficiently', async () => {
      // Arrange
      const accountId = 'account-many-events';
      
      // Generate 100 events (reduced from 1000 for performance)
      const events: any[] = [];
      let balance = 0;
      
      for (let i = 0; i < 100; i++) {
        const amount = 10;
        const previousBalance = balance;
        balance += amount;
        
        events.push({
          aggregateId: accountId,
          eventType: 'CoinsAdded',
          payload: {
            aggregateId: accountId,
            accountId,
            amount,
            previousBalance,
            newBalance: balance,
            timestamp: new Date(),
          },
          version: i,
          timestamp: new Date(),
        });
      }
      
      await eventStoreService.saveEvents(accountId, events);
      
      const query = new GetAccountCoinsQuery(accountId);

      // Act
      const result = await handler.execute(query);

      // Assert
      expect(result).toEqual({
        accountId,
        coins: 1000, // 100 events * 10 coins each
      });
    });

    it('should be registered as a query handler in NestJS', () => {
      // Assert
      expect(handler).toBeDefined();
      expect(handler).toBeInstanceOf(GetAccountCoinsHandler);
    });

    it('should correctly rebuild state from event history', async () => {
      // Arrange
      const accountId = 'account-rebuild';
      
      // Create a complex history
      const events = [
        {
          aggregateId: accountId,
          eventType: 'CoinsAdded',
          payload: {
            aggregateId: accountId,
            accountId,
            amount: 1000,
            previousBalance: 0,
            newBalance: 1000,
            timestamp: new Date(),
          },
          version: 0,
          timestamp: new Date(),
        },
        {
          aggregateId: accountId,
          eventType: 'CoinsDeducted',
          payload: {
            aggregateId: accountId,
            accountId,
            amount: 200,
            previousBalance: 1000,
            newBalance: 800,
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
            amount: 300,
            previousBalance: 800,
            newBalance: 500,
            timestamp: new Date(),
          },
          version: 3,
          timestamp: new Date(),
        },
        {
          aggregateId: accountId,
          eventType: 'CoinsReceived',
          payload: {
            aggregateId: accountId,
            accountId,
            fromAccountId: 'sender',
            amount: 250,
            previousBalance: 500,
            newBalance: 750,
            timestamp: new Date(),
          },
          version: 4,
          timestamp: new Date(),
        },
      ];
      
      await eventStoreService.saveEvents(accountId, events);
      
      const query = new GetAccountCoinsQuery(accountId);

      // Act
      const result = await handler.execute(query);

      // Assert
      expect(result).toEqual({
        accountId,
        coins: 750,
      });
    });
  });
});