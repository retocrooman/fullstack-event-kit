import { CqrsModule } from '@nestjs/cqrs';
import { Test, TestingModule } from '@nestjs/testing';
import { EventStoreService } from '../../../../cqrs/services/event-store.service';
import { AddCoinsCommand } from '../../commands/account.commands';
import { AddCoinsHandler } from './add-coins.handler';

describe('AddCoinsHandler', () => {
  let module: TestingModule;
  let handler: AddCoinsHandler;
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
        AddCoinsHandler,
        EventStoreService,
        {
          provide: 'EVENT_STORE',
          useValue: Promise.resolve(eventStoreInstance),
        },
      ],
    }).compile();

    handler = module.get<AddCoinsHandler>(AddCoinsHandler);
    eventStoreService = module.get<EventStoreService>(EventStoreService);
  });

  afterEach(async () => {
    await module.close();
  });

  describe('execute', () => {
    it('should add coins to an existing account', async () => {
      // Arrange
      const accountId = 'test-account-123';
      const initialAmount = 50;
      const addAmount = 100;
      
      // Setup initial state using the handler itself
      const initialCommand = new AddCoinsCommand(accountId, initialAmount);
      await handler.execute(initialCommand);

      const command = new AddCoinsCommand(accountId, addAmount);

      // Act
      await handler.execute(command);

      // Assert
      const events = await eventStoreService.getEvents(accountId);
      expect(events).toHaveLength(2);
      
      const latestEvent = events[1];
      expect(latestEvent.payload.eventType).toBe('CoinsAdded');
      expect(latestEvent.payload.payload.amount).toBe(addAmount);
      expect(latestEvent.payload.payload.newBalance).toBe(150);
      expect(latestEvent.payload.payload.previousBalance).toBe(50);
    });

    it('should add coins to a new account', async () => {
      // Arrange
      const accountId = 'new-account-456';
      const amount = 200;
      const command = new AddCoinsCommand(accountId, amount);

      // Act
      await handler.execute(command);

      // Assert
      const events = await eventStoreService.getEvents(accountId);
      expect(events).toHaveLength(1);
      
      const event = events[0];
      expect(event.payload.eventType).toBe('CoinsAdded');
      expect(event.payload.payload.accountId).toBe(accountId);
      expect(event.payload.payload.amount).toBe(amount);
      expect(event.payload.payload.newBalance).toBe(200);
      expect(event.payload.payload.previousBalance).toBe(0);
    });

    it('should handle multiple coin additions correctly', async () => {
      // Arrange
      const accountId = 'account-789';
      const amounts = [100, 50, 75];
      
      // Act - Add coins multiple times
      for (const amount of amounts) {
        const command = new AddCoinsCommand(accountId, amount);
        await handler.execute(command);
      }

      // Assert
      const events = await eventStoreService.getEvents(accountId);
      expect(events).toHaveLength(3);
      
      // Check final balance
      const lastEvent = events[2];
      expect(lastEvent.payload.payload.newBalance).toBe(225); // 100 + 50 + 75
      expect(lastEvent.payload.payload.previousBalance).toBe(150); // 100 + 50
    });

    it('should throw an error if amount is negative', async () => {
      // Arrange
      const accountId = 'account-negative';
      const amount = -50;
      const command = new AddCoinsCommand(accountId, amount);

      // Act & Assert
      await expect(handler.execute(command)).rejects.toThrow('Invalid amount');
      
      // Verify no events were saved
      const events = await eventStoreService.getEvents(accountId);
      expect(events).toHaveLength(0);
    });

    it('should throw an error if amount is zero', async () => {
      // Arrange
      const accountId = 'account-zero';
      const amount = 0;
      const command = new AddCoinsCommand(accountId, amount);

      // Act & Assert
      await expect(handler.execute(command)).rejects.toThrow('Invalid amount');
      
      // Verify no events were saved
      const events = await eventStoreService.getEvents(accountId);
      expect(events).toHaveLength(0);
    });

    it('should handle concurrent modification correctly', async () => {
      // Arrange
      const accountId = 'account-concurrent';
      const amount = 50;
      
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
      
      const command = new AddCoinsCommand(accountId, amount);

      // Act
      await handler.execute(command);

      // Assert
      const events = await eventStoreService.getEvents(accountId);
      expect(events).toHaveLength(2);
      
      // Check version increment
      expect(events[0].payload.version).toBe(0);
      expect(events[1].payload.version).toBe(1);
    });

    it('should create valid CoinsAdded event with all required fields', async () => {
      // Arrange
      const accountId = 'account-event-structure';
      const amount = 100;
      const command = new AddCoinsCommand(accountId, amount);

      // Act
      await handler.execute(command);

      // Assert
      const events = await eventStoreService.getEvents(accountId);
      expect(events).toHaveLength(1);
      
      const event = events[0];
      expect(event.aggregateId).toBe(accountId);
      expect(event.payload).toMatchObject({
        aggregateId: accountId,
        eventType: 'CoinsAdded',
        version: 0,
        timestamp: expect.any(Date),
        payload: {
          accountId,
          aggregateId: accountId,
          amount,
          previousBalance: 0,
          newBalance: amount,
          timestamp: expect.any(Date),
        },
      });
    });

    it('should be registered as a command handler in NestJS', () => {
      // Assert
      expect(handler).toBeDefined();
      expect(handler).toBeInstanceOf(AddCoinsHandler);
    });

    it('should handle large amounts correctly', async () => {
      // Arrange
      const accountId = 'account-large-amount';
      const largeAmount = 1000000000;
      const command = new AddCoinsCommand(accountId, largeAmount);

      // Act
      await handler.execute(command);

      // Assert
      const events = await eventStoreService.getEvents(accountId);
      expect(events).toHaveLength(1);
      expect(events[0].payload.payload.newBalance).toBe(largeAmount);
    });

    it('should maintain event order when adding coins rapidly', async () => {
      // Arrange
      const accountId = 'account-rapid';
      const commands = Array.from({ length: 10 }, (_, i) => 
        new AddCoinsCommand(accountId, (i + 1) * 10)
      );

      // Act
      for (const command of commands) {
        await handler.execute(command);
      }

      // Assert
      const events = await eventStoreService.getEvents(accountId);
      expect(events).toHaveLength(10);
      
      // Verify sequential ordering and correct balances
      let expectedBalance = 0;
      events.forEach((event, index) => {
        const amount = (index + 1) * 10;
        expectedBalance += amount;
        expect(event.payload.payload.amount).toBe(amount);
        expect(event.payload.payload.newBalance).toBe(expectedBalance);
        expect(event.payload.version).toBe(index);
      });
    });
  });
});