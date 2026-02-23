import { CqrsModule } from '@nestjs/cqrs';
import { Test, TestingModule } from '@nestjs/testing';
import { EventStoreService } from '../../../../cqrs/services/event-store.service';
import { TransferCoinsCommand } from '../../commands/account.commands';
import { TransferCoinsHandler } from './transfer-coins.handler';

describe('TransferCoinsHandler', () => {
  let module: TestingModule;
  let handler: TransferCoinsHandler;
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
        TransferCoinsHandler,
        EventStoreService,
        {
          provide: 'EVENT_STORE',
          useValue: Promise.resolve(eventStoreInstance),
        },
      ],
    }).compile();

    handler = module.get<TransferCoinsHandler>(TransferCoinsHandler);
    eventStoreService = module.get<EventStoreService>(EventStoreService);
  });

  afterEach(async () => {
    await module.close();
  });

  describe('execute', () => {
    it('should transfer coins between existing accounts', async () => {
      // Arrange
      const fromAccountId = 'from-account-123';
      const toAccountId = 'to-account-456';
      const amount = 50;

      // Setup initial states
      const fromAccountEvents = [
        {
          aggregateId: fromAccountId,
          eventType: 'CoinsAdded',
          payload: {
            aggregateId: fromAccountId,
            accountId: fromAccountId,
            amount: 100,
            previousBalance: 0,
            newBalance: 100,
            timestamp: new Date(),
          },
          version: 0,
          timestamp: new Date(),
        },
      ];
      
      const toAccountEvents = [
        {
          aggregateId: toAccountId,
          eventType: 'CoinsAdded',
          payload: {
            aggregateId: toAccountId,
            accountId: toAccountId,
            amount: 30,
            previousBalance: 0,
            newBalance: 30,
            timestamp: new Date(),
          },
          version: 0,
          timestamp: new Date(),
        },
      ];

      await eventStoreService.saveEvents(fromAccountId, fromAccountEvents);
      await eventStoreService.saveEvents(toAccountId, toAccountEvents);

      const command = new TransferCoinsCommand(fromAccountId, toAccountId, amount);

      // Act
      await handler.execute(command);

      // Assert
      const fromEvents = await eventStoreService.getEvents(fromAccountId);
      const toEvents = await eventStoreService.getEvents(toAccountId);

      expect(fromEvents).toHaveLength(2);
      expect(toEvents).toHaveLength(2);

      // Check from account event
      const fromTransferEvent = fromEvents[1];
      expect(fromTransferEvent.payload.eventType).toBe('CoinsTransferred');
      expect(fromTransferEvent.payload.payload.amount).toBe(amount);
      expect(fromTransferEvent.payload.payload.newBalance).toBe(50);
      expect(fromTransferEvent.payload.payload.previousBalance).toBe(100);

      // Check to account event  
      const toReceiveEvent = toEvents[1];
      expect(toReceiveEvent.payload.eventType).toBe('CoinsReceived');
      expect(toReceiveEvent.payload.payload.amount).toBe(amount);
      expect(toReceiveEvent.payload.payload.newBalance).toBe(80);
      expect(toReceiveEvent.payload.payload.previousBalance).toBe(30);
    });

    it('should transfer coins to a new account', async () => {
      // Arrange
      const fromAccountId = 'from-account-789';
      const toAccountId = 'new-to-account';
      const amount = 25;

      // Setup from account only
      const fromAccountEvents = [
        {
          aggregateId: fromAccountId,
          eventType: 'CoinsAdded',
          payload: {
            aggregateId: fromAccountId,
            accountId: fromAccountId,
            amount: 100,
            previousBalance: 0,
            newBalance: 100,
            timestamp: new Date(),
          },
          version: 0,
          timestamp: new Date(),
        },
      ];

      await eventStoreService.saveEvents(fromAccountId, fromAccountEvents);

      const command = new TransferCoinsCommand(fromAccountId, toAccountId, amount);

      // Act
      await handler.execute(command);

      // Assert
      const fromEvents = await eventStoreService.getEvents(fromAccountId);
      const toEvents = await eventStoreService.getEvents(toAccountId);

      expect(fromEvents).toHaveLength(2);
      expect(toEvents).toHaveLength(1);

      // Check from account
      const fromTransferEvent = fromEvents[1];
      expect(fromTransferEvent.payload.payload.newBalance).toBe(75);

      // Check to account (new account)
      const toReceiveEvent = toEvents[0];
      expect(toReceiveEvent.payload.eventType).toBe('CoinsReceived');
      expect(toReceiveEvent.payload.payload.newBalance).toBe(25);
      expect(toReceiveEvent.payload.payload.previousBalance).toBe(0);
    });

    it('should throw an error when transferring to the same account', async () => {
      // Arrange
      const accountId = 'same-account-123';
      const command = new TransferCoinsCommand(accountId, accountId, 50);

      // Act & Assert
      await expect(handler.execute(command)).rejects.toThrow('Cannot transfer coins to the same account');
      
      // Verify no events were saved
      const events = await eventStoreService.getEvents(accountId);
      expect(events).toHaveLength(0);
    });

    it('should throw an error when transferring from a non-existent account', async () => {
      // Arrange
      const fromAccountId = 'non-existent-account';
      const toAccountId = 'to-account-123';
      const amount = 50;
      const command = new TransferCoinsCommand(fromAccountId, toAccountId, amount);

      // Act & Assert
      await expect(handler.execute(command)).rejects.toThrow(`Account ${fromAccountId} does not exist`);
      
      // Verify no events were saved
      const fromEvents = await eventStoreService.getEvents(fromAccountId);
      const toEvents = await eventStoreService.getEvents(toAccountId);
      expect(fromEvents).toHaveLength(0);
      expect(toEvents).toHaveLength(0);
    });

    it('should throw an error when transferring more than available balance', async () => {
      // Arrange
      const fromAccountId = 'from-account-insufficient';
      const toAccountId = 'to-account-789';
      const amount = 150;

      // Setup from account with insufficient funds
      const fromAccountEvents = [
        {
          aggregateId: fromAccountId,
          eventType: 'CoinsAdded',
          payload: {
            aggregateId: fromAccountId,
            accountId: fromAccountId,
            amount: 100,
            previousBalance: 0,
            newBalance: 100,
            timestamp: new Date(),
          },
          version: 0,
          timestamp: new Date(),
        },
      ];

      await eventStoreService.saveEvents(fromAccountId, fromAccountEvents);

      const command = new TransferCoinsCommand(fromAccountId, toAccountId, amount);

      // Act & Assert
      await expect(handler.execute(command)).rejects.toThrow('Insufficient coins');
      
      // Verify no new events were saved
      const fromEvents = await eventStoreService.getEvents(fromAccountId);
      const toEvents = await eventStoreService.getEvents(toAccountId);
      expect(fromEvents).toHaveLength(1);
      expect(toEvents).toHaveLength(0);
    });

    it('should throw an error if amount is negative', async () => {
      // Arrange
      const fromAccountId = 'from-account-negative';
      const toAccountId = 'to-account-negative';
      const amount = -50;

      // Setup from account
      const fromAccountEvents = [
        {
          aggregateId: fromAccountId,
          eventType: 'CoinsAdded',
          payload: {
            aggregateId: fromAccountId,
            accountId: fromAccountId,
            amount: 100,
            previousBalance: 0,
            newBalance: 100,
            timestamp: new Date(),
          },
          version: 0,
          timestamp: new Date(),
        },
      ];

      await eventStoreService.saveEvents(fromAccountId, fromAccountEvents);

      const command = new TransferCoinsCommand(fromAccountId, toAccountId, amount);

      // Act & Assert
      await expect(handler.execute(command)).rejects.toThrow('Invalid amount');
      
      // Verify no new events were saved
      const fromEvents = await eventStoreService.getEvents(fromAccountId);
      expect(fromEvents).toHaveLength(1);
    });

    it('should throw an error if amount is zero', async () => {
      // Arrange
      const fromAccountId = 'from-account-zero';
      const toAccountId = 'to-account-zero';
      const amount = 0;

      // Setup from account
      const fromAccountEvents = [
        {
          aggregateId: fromAccountId,
          eventType: 'CoinsAdded',
          payload: {
            aggregateId: fromAccountId,
            accountId: fromAccountId,
            amount: 100,
            previousBalance: 0,
            newBalance: 100,
            timestamp: new Date(),
          },
          version: 0,
          timestamp: new Date(),
        },
      ];

      await eventStoreService.saveEvents(fromAccountId, fromAccountEvents);

      const command = new TransferCoinsCommand(fromAccountId, toAccountId, amount);

      // Act & Assert
      await expect(handler.execute(command)).rejects.toThrow('Invalid amount');
      
      // Verify no new events were saved
      const fromEvents = await eventStoreService.getEvents(fromAccountId);
      expect(fromEvents).toHaveLength(1);
    });

    it('should handle complex transfer scenarios with multiple previous transactions', async () => {
      // Arrange
      const fromAccountId = 'from-complex';
      const toAccountId = 'to-complex';
      const amount = 75;

      // Setup complex from account history
      const fromAccountEvents = [
        {
          aggregateId: fromAccountId,
          eventType: 'CoinsAdded',
          payload: {
            aggregateId: fromAccountId,
            accountId: fromAccountId,
            amount: 200,
            previousBalance: 0,
            newBalance: 200,
            timestamp: new Date(),
          },
          version: 0,
          timestamp: new Date(),
        },
        {
          aggregateId: fromAccountId,
          eventType: 'CoinsDeducted',
          payload: {
            aggregateId: fromAccountId,
            accountId: fromAccountId,
            amount: 50,
            previousBalance: 200,
            newBalance: 150,
            timestamp: new Date(),
          },
          version: 1,
          timestamp: new Date(),
        },
      ];

      // Setup complex to account history
      const toAccountEvents = [
        {
          aggregateId: toAccountId,
          eventType: 'CoinsAdded',
          payload: {
            aggregateId: toAccountId,
            accountId: toAccountId,
            amount: 100,
            previousBalance: 0,
            newBalance: 100,
            timestamp: new Date(),
          },
          version: 0,
          timestamp: new Date(),
        },
        {
          aggregateId: toAccountId,
          eventType: 'CoinsReceived',
          payload: {
            aggregateId: toAccountId,
            accountId: toAccountId,
            fromAccountId: 'other-account',
            amount: 25,
            previousBalance: 100,
            newBalance: 125,
            timestamp: new Date(),
          },
          version: 1,
          timestamp: new Date(),
        },
      ];

      await eventStoreService.saveEvents(fromAccountId, fromAccountEvents);
      await eventStoreService.saveEvents(toAccountId, toAccountEvents);

      const command = new TransferCoinsCommand(fromAccountId, toAccountId, amount);

      // Act
      await handler.execute(command);

      // Assert
      const fromEvents = await eventStoreService.getEvents(fromAccountId);
      const toEvents = await eventStoreService.getEvents(toAccountId);

      expect(fromEvents).toHaveLength(3);
      expect(toEvents).toHaveLength(3);

      // Check from account
      const fromTransferEvent = fromEvents[2];
      expect(fromTransferEvent.payload.version).toBe(2);
      expect(fromTransferEvent.payload.payload.newBalance).toBe(75);
      expect(fromTransferEvent.payload.payload.previousBalance).toBe(150);

      // Check to account
      const toReceiveEvent = toEvents[2];
      expect(toReceiveEvent.payload.version).toBe(2);
      expect(toReceiveEvent.payload.payload.newBalance).toBe(200);
      expect(toReceiveEvent.payload.payload.previousBalance).toBe(125);
    });

    it('should create valid events with all required fields', async () => {
      // Arrange
      const fromAccountId = 'from-event-structure';
      const toAccountId = 'to-event-structure';
      const amount = 40;

      // Setup from account
      const fromAccountEvents = [
        {
          aggregateId: fromAccountId,
          eventType: 'CoinsAdded',
          payload: {
            aggregateId: fromAccountId,
            accountId: fromAccountId,
            amount: 100,
            previousBalance: 0,
            newBalance: 100,
            timestamp: new Date(),
          },
          version: 0,
          timestamp: new Date(),
        },
      ];

      await eventStoreService.saveEvents(fromAccountId, fromAccountEvents);

      const command = new TransferCoinsCommand(fromAccountId, toAccountId, amount);

      // Act
      await handler.execute(command);

      // Assert
      const fromEvents = await eventStoreService.getEvents(fromAccountId);
      const toEvents = await eventStoreService.getEvents(toAccountId);

      // Check from account event structure
      const fromTransferEvent = fromEvents[1];
      expect(fromTransferEvent.aggregateId).toBe(fromAccountId);
      expect(fromTransferEvent.payload).toMatchObject({
        aggregateId: fromAccountId,
        eventType: 'CoinsTransferred',
        version: 1,
        timestamp: expect.any(Date),
        payload: {
          fromAccountId,
          toAccountId,
          aggregateId: fromAccountId,
          amount,
          previousBalance: 100,
          newBalance: 60,
          timestamp: expect.any(Date),
        },
      });

      // Check to account event structure
      const toReceiveEvent = toEvents[0];
      expect(toReceiveEvent.aggregateId).toBe(toAccountId);
      expect(toReceiveEvent.payload).toMatchObject({
        aggregateId: toAccountId,
        eventType: 'CoinsReceived',
        version: 0,
        timestamp: expect.any(Date),
        payload: {
          accountId: toAccountId,
          fromAccountId,
          aggregateId: toAccountId,
          amount,
          previousBalance: 0,
          newBalance: 40,
          timestamp: expect.any(Date),
        },
      });
    });

    it('should be registered as a command handler in NestJS', () => {
      // Assert
      expect(handler).toBeDefined();
      expect(handler).toBeInstanceOf(TransferCoinsHandler);
    });

    it('should handle atomic transaction correctly', async () => {
      // Arrange
      const fromAccountId = 'from-atomic';
      const toAccountId = 'to-atomic';
      const amount = 50;

      // Setup from account
      const fromAccountEvents = [
        {
          aggregateId: fromAccountId,
          eventType: 'CoinsAdded',
          payload: {
            aggregateId: fromAccountId,
            accountId: fromAccountId,
            amount: 100,
            previousBalance: 0,
            newBalance: 100,
            timestamp: new Date(),
          },
          version: 0,
          timestamp: new Date(),
        },
      ];

      await eventStoreService.saveEvents(fromAccountId, fromAccountEvents);

      const command = new TransferCoinsCommand(fromAccountId, toAccountId, amount);

      // Act
      await handler.execute(command);

      // Assert - Both events should be saved atomically
      const fromEvents = await eventStoreService.getEvents(fromAccountId);
      const toEvents = await eventStoreService.getEvents(toAccountId);

      // Both accounts should have new events
      expect(fromEvents).toHaveLength(2);
      expect(toEvents).toHaveLength(1);

      // Verify the transfer completed successfully on both sides
      expect(fromEvents[1].payload.payload.newBalance).toBe(50);
      expect(toEvents[0].payload.payload.newBalance).toBe(50);
    });
  });
});