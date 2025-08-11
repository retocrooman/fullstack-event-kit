import { CqrsModule } from '@nestjs/cqrs';
import { Test, TestingModule } from '@nestjs/testing';
import { EventStoreService } from '../../../../cqrs/services/event-store.service';
import { AccountDomainEvent } from '../../../domain/account-events';
import { TransferCoinsCommand } from '../../commands/account.commands';
import { TransferCoinsHandler } from './transfer-coins.handler';

describe('TransferCoinsHandler', () => {
  let module: TestingModule;
  let handler: TransferCoinsHandler;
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
        TransferCoinsHandler,
        {
          provide: EventStoreService,
          useValue: mockEventStoreService,
        },
      ],
    }).compile();

    handler = module.get<TransferCoinsHandler>(TransferCoinsHandler);
    eventStoreService = module.get(EventStoreService) as jest.Mocked<EventStoreService>;
  });

  afterEach(async () => {
    jest.clearAllMocks();
    await module.close();
  });

  describe('execute', () => {
    it('should transfer coins between existing accounts', async () => {
      // Arrange
      const fromAccountId = 'from-account-123';
      const toAccountId = 'to-account-456';
      const amount = 50;
      const command = new TransferCoinsCommand(fromAccountId, toAccountId, amount);

      const fromAccountEvents: AccountDomainEvent[] = [
        {
          eventType: 'CoinsAdded',
          aggregateId: fromAccountId,
          payload: {
            accountId: fromAccountId,
            amount: 100,
            previousBalance: 0,
            newBalance: 100,
            timestamp: new Date('2024-01-01'),
          },
          version: 1,
          timestamp: new Date('2024-01-01'),
        },
      ];

      const toAccountEvents: AccountDomainEvent[] = [
        {
          eventType: 'CoinsAdded',
          aggregateId: toAccountId,
          payload: {
            accountId: toAccountId,
            amount: 30,
            previousBalance: 0,
            newBalance: 30,
            timestamp: new Date('2024-01-01'),
          },
          version: 1,
          timestamp: new Date('2024-01-01'),
        },
      ];

      eventStoreService.getEvents
        .mockResolvedValueOnce(fromAccountEvents)
        .mockResolvedValueOnce(toAccountEvents);
      eventStoreService.saveEventsTransaction.mockResolvedValue();

      // Act
      await handler.execute(command);

      // Assert
      expect(eventStoreService.getEvents).toHaveBeenCalledWith(fromAccountId);
      expect(eventStoreService.getEvents).toHaveBeenCalledWith(toAccountId);
      expect(eventStoreService.saveEventsTransaction).toHaveBeenCalledWith([
        {
          aggregateId: fromAccountId,
          events: expect.arrayContaining([
            expect.objectContaining({
              eventType: 'CoinsTransferred',
              payload: expect.objectContaining({
                fromAccountId,
                toAccountId,
                amount,
                newBalance: 50,
                previousBalance: 100,
              }),
            }),
          ]),
        },
        {
          aggregateId: toAccountId,
          events: expect.arrayContaining([
            expect.objectContaining({
              eventType: 'CoinsReceived',
              payload: expect.objectContaining({
                accountId: toAccountId,
                fromAccountId,
                amount,
                newBalance: 80,
                previousBalance: 30,
              }),
            }),
          ]),
        },
      ]);
    });

    it('should transfer coins to a new account', async () => {
      // Arrange
      const fromAccountId = 'from-account-789';
      const toAccountId = 'new-to-account';
      const amount = 25;
      const command = new TransferCoinsCommand(fromAccountId, toAccountId, amount);

      const fromAccountEvents: AccountDomainEvent[] = [
        {
          eventType: 'CoinsAdded',
          aggregateId: fromAccountId,
          payload: {
            accountId: fromAccountId,
            amount: 100,
            previousBalance: 0,
            newBalance: 100,
            timestamp: new Date('2024-01-01'),
          },
          version: 1,
          timestamp: new Date('2024-01-01'),
        },
      ];

      eventStoreService.getEvents
        .mockResolvedValueOnce(fromAccountEvents)
        .mockResolvedValueOnce([]); // To account doesn't exist
      eventStoreService.saveEventsTransaction.mockResolvedValue();

      // Act
      await handler.execute(command);

      // Assert
      expect(eventStoreService.getEvents).toHaveBeenCalledWith(fromAccountId);
      expect(eventStoreService.getEvents).toHaveBeenCalledWith(toAccountId);
      expect(eventStoreService.saveEventsTransaction).toHaveBeenCalledWith([
        {
          aggregateId: fromAccountId,
          events: expect.arrayContaining([
            expect.objectContaining({
              eventType: 'CoinsTransferred',
              payload: expect.objectContaining({
                fromAccountId,
                toAccountId,
                amount,
                newBalance: 75,
                previousBalance: 100,
              }),
            }),
          ]),
        },
        {
          aggregateId: toAccountId,
          events: expect.arrayContaining([
            expect.objectContaining({
              eventType: 'CoinsReceived',
              payload: expect.objectContaining({
                accountId: toAccountId,
                fromAccountId,
                amount,
                newBalance: 25,
                previousBalance: 0,
              }),
            }),
          ]),
        },
      ]);
    });

    it('should throw an error when transferring to the same account', async () => {
      // Arrange
      const accountId = 'same-account-123';
      const command = new TransferCoinsCommand(accountId, accountId, 50);

      // Act & Assert
      await expect(handler.execute(command)).rejects.toThrow('Cannot transfer coins to the same account');
      expect(eventStoreService.getEvents).not.toHaveBeenCalled();
      expect(eventStoreService.saveEventsTransaction).not.toHaveBeenCalled();
    });

    it('should throw an error when transferring from a non-existent account', async () => {
      // Arrange
      const fromAccountId = 'non-existent-account';
      const toAccountId = 'to-account-123';
      const amount = 50;
      const command = new TransferCoinsCommand(fromAccountId, toAccountId, amount);

      eventStoreService.getEvents
        .mockResolvedValueOnce([]) // From account doesn't exist
        .mockResolvedValueOnce([]);

      // Act & Assert
      await expect(handler.execute(command)).rejects.toThrow(`Account ${fromAccountId} does not exist`);
      expect(eventStoreService.saveEventsTransaction).not.toHaveBeenCalled();
    });

    it('should throw an error when transferring more than available balance', async () => {
      // Arrange
      const fromAccountId = 'from-account-insufficient';
      const toAccountId = 'to-account-789';
      const amount = 150;
      const command = new TransferCoinsCommand(fromAccountId, toAccountId, amount);

      const fromAccountEvents: AccountDomainEvent[] = [
        {
          eventType: 'CoinsAdded',
          aggregateId: fromAccountId,
          payload: {
            accountId: fromAccountId,
            amount: 100,
            previousBalance: 0,
            newBalance: 100,
            timestamp: new Date('2024-01-01'),
          },
          version: 1,
          timestamp: new Date('2024-01-01'),
        },
      ];

      eventStoreService.getEvents
        .mockResolvedValueOnce(fromAccountEvents)
        .mockResolvedValueOnce([]);

      // Act & Assert
      await expect(handler.execute(command)).rejects.toThrow('Insufficient coins');
      expect(eventStoreService.saveEventsTransaction).not.toHaveBeenCalled();
    });

    it('should throw an error if amount is negative', async () => {
      // Arrange
      const fromAccountId = 'from-account-negative';
      const toAccountId = 'to-account-negative';
      const amount = -50;
      const command = new TransferCoinsCommand(fromAccountId, toAccountId, amount);

      const fromAccountEvents: AccountDomainEvent[] = [
        {
          eventType: 'CoinsAdded',
          aggregateId: fromAccountId,
          payload: {
            accountId: fromAccountId,
            amount: 100,
            previousBalance: 0,
            newBalance: 100,
            timestamp: new Date('2024-01-01'),
          },
          version: 1,
          timestamp: new Date('2024-01-01'),
        },
      ];

      eventStoreService.getEvents
        .mockResolvedValueOnce(fromAccountEvents)
        .mockResolvedValueOnce([]);

      // Act & Assert
      await expect(handler.execute(command)).rejects.toThrow('Invalid amount');
      expect(eventStoreService.saveEventsTransaction).not.toHaveBeenCalled();
    });

    it('should throw an error if amount is zero', async () => {
      // Arrange
      const fromAccountId = 'from-account-zero';
      const toAccountId = 'to-account-zero';
      const amount = 0;
      const command = new TransferCoinsCommand(fromAccountId, toAccountId, amount);

      const fromAccountEvents: AccountDomainEvent[] = [
        {
          eventType: 'CoinsAdded',
          aggregateId: fromAccountId,
          payload: {
            accountId: fromAccountId,
            amount: 100,
            previousBalance: 0,
            newBalance: 100,
            timestamp: new Date('2024-01-01'),
          },
          version: 1,
          timestamp: new Date('2024-01-01'),
        },
      ];

      eventStoreService.getEvents
        .mockResolvedValueOnce(fromAccountEvents)
        .mockResolvedValueOnce([]);

      // Act & Assert
      await expect(handler.execute(command)).rejects.toThrow('Invalid amount');
      expect(eventStoreService.saveEventsTransaction).not.toHaveBeenCalled();
    });

    it('should propagate EventStore errors', async () => {
      // Arrange
      const fromAccountId = 'from-account-error';
      const toAccountId = 'to-account-error';
      const amount = 50;
      const command = new TransferCoinsCommand(fromAccountId, toAccountId, amount);
      const error = new Error('EventStore connection failed');

      eventStoreService.getEvents.mockRejectedValue(error);

      // Act & Assert
      await expect(handler.execute(command)).rejects.toThrow('EventStore connection failed');
      expect(eventStoreService.saveEventsTransaction).not.toHaveBeenCalled();
    });

    it('should handle complex transfer scenarios with multiple previous transactions', async () => {
      // Arrange
      const fromAccountId = 'from-complex';
      const toAccountId = 'to-complex';
      const amount = 75;
      const command = new TransferCoinsCommand(fromAccountId, toAccountId, amount);

      const fromAccountEvents: AccountDomainEvent[] = [
        {
          aggregateId: fromAccountId,
          eventType: 'CoinsAdded',
          payload: {
            accountId: fromAccountId,
            amount: 200,
            previousBalance: 0,
            newBalance: 200,
            timestamp: new Date('2024-01-01'),
          },
          version: 1,
          timestamp: new Date('2024-01-01'),
        },
        {
          aggregateId: fromAccountId,
          eventType: 'CoinsDeducted',
          payload: {
            accountId: fromAccountId,
            amount: 50,
            previousBalance: 200,
            newBalance: 150,
            timestamp: new Date('2024-01-02'),
          },
          version: 2,
          timestamp: new Date('2024-01-02'),
        },
      ];

      const toAccountEvents: AccountDomainEvent[] = [
        {
          aggregateId: toAccountId,
          eventType: 'CoinsAdded',
          payload: {
            accountId: toAccountId,
            amount: 100,
            previousBalance: 0,
            newBalance: 100,
            timestamp: new Date('2024-01-01'),
          },
          version: 1,
          timestamp: new Date('2024-01-01'),
        },
        {
          aggregateId: toAccountId,
          eventType: 'CoinsReceived',
          payload: {
            accountId: toAccountId,
            fromAccountId: 'other-account',
            amount: 25,
            previousBalance: 100,
            newBalance: 125,
            timestamp: new Date('2024-01-02'),
          },
          version: 2,
          timestamp: new Date('2024-01-02'),
        },
      ];

      eventStoreService.getEvents
        .mockResolvedValueOnce(fromAccountEvents)
        .mockResolvedValueOnce(toAccountEvents);
      eventStoreService.saveEventsTransaction.mockResolvedValue();

      // Act
      await handler.execute(command);

      // Assert
      const savedTransactions = eventStoreService.saveEventsTransaction.mock.calls[0][0] as any;
      
      expect(savedTransactions[0].events[0]).toMatchObject({
        eventType: 'CoinsTransferred',
        version: 3,
        payload: expect.objectContaining({
          fromAccountId,
          toAccountId,
          amount,
          newBalance: 75,
          previousBalance: 150,
        }),
      });
      
      expect(savedTransactions[1].events[0]).toMatchObject({
        eventType: 'CoinsReceived',
        version: 3,
        payload: expect.objectContaining({
          accountId: toAccountId,
          fromAccountId,
          amount,
          newBalance: 200,
          previousBalance: 125,
        }),
      });
    });

    it('should create valid events with all required fields', async () => {
      // Arrange
      const fromAccountId = 'from-event-structure';
      const toAccountId = 'to-event-structure';
      const amount = 40;
      const command = new TransferCoinsCommand(fromAccountId, toAccountId, amount);

      const fromAccountEvents: AccountDomainEvent[] = [
        {
          aggregateId: fromAccountId,
          eventType: 'CoinsAdded',
          payload: {
            accountId: fromAccountId,
            amount: 100,
            previousBalance: 0,
            newBalance: 100,
            timestamp: new Date('2024-01-01'),
          },
          version: 1,
          timestamp: new Date('2024-01-01'),
        },
      ];

      eventStoreService.getEvents
        .mockResolvedValueOnce(fromAccountEvents)
        .mockResolvedValueOnce([]);
      eventStoreService.saveEventsTransaction.mockResolvedValue();

      // Act
      await handler.execute(command);

      // Assert
      const savedTransactions = eventStoreService.saveEventsTransaction.mock.calls[0][0] as any;
      
      expect(savedTransactions[0].events[0]).toEqual(
        expect.objectContaining({
          aggregateId: fromAccountId,
          eventType: 'CoinsTransferred',
          version: 2,
          timestamp: expect.any(Date),
          payload: expect.objectContaining({
            fromAccountId,
            toAccountId,
            aggregateId: fromAccountId,
            amount,
            previousBalance: 100,
            newBalance: 60,
            timestamp: expect.any(Date),
          }),
        }),
      );
      
      expect(savedTransactions[1].events[0]).toEqual(
        expect.objectContaining({
          aggregateId: toAccountId,
          eventType: 'CoinsReceived',
          version: 1,
          timestamp: expect.any(Date),
          payload: expect.objectContaining({
            accountId: toAccountId,
            fromAccountId,
            aggregateId: toAccountId,
            amount,
            previousBalance: 0,
            newBalance: 40,
            timestamp: expect.any(Date),
          }),
        }),
      );
    });

    it('should be registered as a command handler in NestJS', () => {
      // Assert
      expect(handler).toBeDefined();
      expect(handler).toBeInstanceOf(TransferCoinsHandler);
    });
  });
});