import { CqrsModule } from '@nestjs/cqrs';
import { Test, TestingModule } from '@nestjs/testing';
import { EventStoreService } from '../../../../cqrs/services/event-store.service';
import { DeductCoinsCommand } from '../../commands/account.commands';
import { DeductCoinsHandler } from './deduct-coins.handler';

describe('DeductCoinsHandler', () => {
  let module: TestingModule;
  let handler: DeductCoinsHandler;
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
        DeductCoinsHandler,
        EventStoreService,
        {
          provide: 'EVENT_STORE',
          useValue: Promise.resolve(eventStoreInstance),
        },
      ],
    }).compile();

    handler = module.get<DeductCoinsHandler>(DeductCoinsHandler);
    eventStoreService = module.get<EventStoreService>(EventStoreService);
  });

  afterEach(async () => {
    await module.close();
  });

  describe('execute', () => {
    it('should deduct coins from an existing account', async () => {
      // Arrange
      const accountId = 'test-account-123';
      const initialAmount = 100;
      const deductAmount = 30;
      
      // Setup initial state
      const initialEvent = {
        aggregateId: accountId,
        eventType: 'CoinsAdded',
        payload: {
          aggregateId: accountId,
          accountId,
          amount: initialAmount,
          previousBalance: 0,
          newBalance: initialAmount,
          timestamp: new Date(),
        },
        version: 0,
        timestamp: new Date(),
      };
      await eventStoreService.saveEvents(accountId, [initialEvent]);

      const command = new DeductCoinsCommand(accountId, deductAmount);

      // Act
      await handler.execute(command);

      // Assert
      const events = await eventStoreService.getEvents(accountId);
      expect(events).toHaveLength(2);
      
      const latestEvent = events[1];
      expect(latestEvent.payload.eventType).toBe('CoinsDeducted');
      expect(latestEvent.payload.payload.amount).toBe(deductAmount);
      expect(latestEvent.payload.payload.newBalance).toBe(70);
      expect(latestEvent.payload.payload.previousBalance).toBe(100);
    });

    it('should handle multiple deductions correctly', async () => {
      // Arrange
      const accountId = 'account-789';
      
      // Setup initial state with 200 coins
      const setupEvents = [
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
      ];
      await eventStoreService.saveEvents(accountId, setupEvents);
      
      // Act - Deduct 50, then 25
      await handler.execute(new DeductCoinsCommand(accountId, 50));
      await handler.execute(new DeductCoinsCommand(accountId, 25));

      // Assert
      const events = await eventStoreService.getEvents(accountId);
      expect(events).toHaveLength(3);
      
      // Check final balance
      const lastEvent = events[2];
      expect(lastEvent.payload.payload.newBalance).toBe(125);
      expect(lastEvent.payload.payload.previousBalance).toBe(150);
    });

    it('should throw an error when deducting from a new account with zero balance', async () => {
      // Arrange
      const accountId = 'new-account-456';
      const amount = 50;
      const command = new DeductCoinsCommand(accountId, amount);

      // Act & Assert
      await expect(handler.execute(command)).rejects.toThrow('Insufficient coins');
      
      // Verify no events were saved
      const events = await eventStoreService.getEvents(accountId);
      expect(events).toHaveLength(0);
    });

    it('should throw an error when deducting more than available balance', async () => {
      // Arrange
      const accountId = 'account-insufficient';
      const initialAmount = 100;
      const deductAmount = 150;
      
      // Setup initial state
      const initialEvent = {
        aggregateId: accountId,
        eventType: 'CoinsAdded',
        payload: {
          aggregateId: accountId,
          accountId,
          amount: initialAmount,
          previousBalance: 0,
          newBalance: initialAmount,
          timestamp: new Date(),
        },
        version: 0,
        timestamp: new Date(),
      };
      await eventStoreService.saveEvents(accountId, [initialEvent]);

      const command = new DeductCoinsCommand(accountId, deductAmount);

      // Act & Assert
      await expect(handler.execute(command)).rejects.toThrow('Insufficient coins');
      
      // Verify only the initial event exists
      const events = await eventStoreService.getEvents(accountId);
      expect(events).toHaveLength(1);
    });

    it('should throw an error if amount is negative', async () => {
      // Arrange
      const accountId = 'account-negative';
      const initialAmount = 100;
      
      // Setup initial state
      const initialEvent = {
        aggregateId: accountId,
        eventType: 'CoinsAdded',
        payload: {
          aggregateId: accountId,
          accountId,
          amount: initialAmount,
          previousBalance: 0,
          newBalance: initialAmount,
          timestamp: new Date(),
        },
        version: 0,
        timestamp: new Date(),
      };
      await eventStoreService.saveEvents(accountId, [initialEvent]);

      const command = new DeductCoinsCommand(accountId, -50);

      // Act & Assert
      await expect(handler.execute(command)).rejects.toThrow('Invalid amount');
      
      // Verify no new events were saved
      const events = await eventStoreService.getEvents(accountId);
      expect(events).toHaveLength(1);
    });

    it('should throw an error if amount is zero', async () => {
      // Arrange
      const accountId = 'account-zero';
      const initialAmount = 100;
      
      // Setup initial state
      const initialEvent = {
        aggregateId: accountId,
        eventType: 'CoinsAdded',
        payload: {
          aggregateId: accountId,
          accountId,
          amount: initialAmount,
          previousBalance: 0,
          newBalance: initialAmount,
          timestamp: new Date(),
        },
        version: 0,
        timestamp: new Date(),
      };
      await eventStoreService.saveEvents(accountId, [initialEvent]);

      const command = new DeductCoinsCommand(accountId, 0);

      // Act & Assert
      await expect(handler.execute(command)).rejects.toThrow('Invalid amount');
      
      // Verify no new events were saved
      const events = await eventStoreService.getEvents(accountId);
      expect(events).toHaveLength(1);
    });

    it('should handle concurrent modification correctly', async () => {
      // Arrange
      const accountId = 'account-concurrent';
      
      // Setup initial state
      const initialEvent = {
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
      };
      await eventStoreService.saveEvents(accountId, [initialEvent]);
      
      const command = new DeductCoinsCommand(accountId, 30);

      // Act
      await handler.execute(command);

      // Assert
      const events = await eventStoreService.getEvents(accountId);
      expect(events).toHaveLength(2);
      
      // Check version increment
      expect(events[0].payload.version).toBe(0);
      expect(events[1].payload.version).toBe(1);
    });

    it('should create valid CoinsDeducted event with all required fields', async () => {
      // Arrange
      const accountId = 'account-event-structure';
      const initialAmount = 100;
      const deductAmount = 40;
      
      // Setup initial state
      const initialEvent = {
        aggregateId: accountId,
        eventType: 'CoinsAdded',
        payload: {
          aggregateId: accountId,
          accountId,
          amount: initialAmount,
          previousBalance: 0,
          newBalance: initialAmount,
          timestamp: new Date(),
        },
        version: 0,
        timestamp: new Date(),
      };
      await eventStoreService.saveEvents(accountId, [initialEvent]);

      const command = new DeductCoinsCommand(accountId, deductAmount);

      // Act
      await handler.execute(command);

      // Assert
      const events = await eventStoreService.getEvents(accountId);
      expect(events).toHaveLength(2);
      
      const event = events[1];
      expect(event.aggregateId).toBe(accountId);
      expect(event.payload).toMatchObject({
        aggregateId: accountId,
        eventType: 'CoinsDeducted',
        version: 1,
        timestamp: expect.any(Date),
        payload: {
          accountId,
          aggregateId: accountId,
          amount: deductAmount,
          previousBalance: 100,
          newBalance: 60,
          timestamp: expect.any(Date),
        },
      });
    });

    it('should be registered as a command handler in NestJS', () => {
      // Assert
      expect(handler).toBeDefined();
      expect(handler).toBeInstanceOf(DeductCoinsHandler);
    });

    it('should deduct exact balance correctly', async () => {
      // Arrange
      const accountId = 'account-exact-balance';
      const balance = 100;
      
      // Setup initial state
      const initialEvent = {
        aggregateId: accountId,
        eventType: 'CoinsAdded',
        payload: {
          aggregateId: accountId,
          accountId,
          amount: balance,
          previousBalance: 0,
          newBalance: balance,
          timestamp: new Date(),
        },
        version: 0,
        timestamp: new Date(),
      };
      await eventStoreService.saveEvents(accountId, [initialEvent]);

      const command = new DeductCoinsCommand(accountId, balance);

      // Act
      await handler.execute(command);

      // Assert
      const events = await eventStoreService.getEvents(accountId);
      expect(events).toHaveLength(2);
      
      const lastEvent = events[1];
      expect(lastEvent.payload.payload.newBalance).toBe(0);
      expect(lastEvent.payload.payload.previousBalance).toBe(balance);
    });

    it('should handle complex deduction scenarios', async () => {
      // Arrange
      const accountId = 'account-complex';
      
      // Setup complex initial state
      const setupEvents = [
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
          eventType: 'CoinsAdded',
          payload: {
            aggregateId: accountId,
            accountId,
            amount: 50,
            previousBalance: 400,
            newBalance: 450,
            timestamp: new Date(),
          },
          version: 2,
          timestamp: new Date(),
        },
      ];
      await eventStoreService.saveEvents(accountId, setupEvents);

      const command = new DeductCoinsCommand(accountId, 150);

      // Act
      await handler.execute(command);

      // Assert
      const events = await eventStoreService.getEvents(accountId);
      expect(events).toHaveLength(4);
      
      const lastEvent = events[3];
      expect(lastEvent.payload.payload.newBalance).toBe(300);
      expect(lastEvent.payload.payload.previousBalance).toBe(450);
      expect(lastEvent.payload.version).toBe(3);
    });
  });
});