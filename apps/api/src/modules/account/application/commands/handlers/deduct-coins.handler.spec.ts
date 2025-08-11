import { CqrsModule } from '@nestjs/cqrs';
import { Test, TestingModule } from '@nestjs/testing';
import { EventStoreService } from '../../../../cqrs/services/event-store.service';
import { AccountDomainEvent } from '../../../domain/account-events';
import { DeductCoinsCommand } from '../../commands/account.commands';
import { DeductCoinsHandler } from './deduct-coins.handler';

describe('DeductCoinsHandler', () => {
  let module: TestingModule;
  let handler: DeductCoinsHandler;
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
        DeductCoinsHandler,
        {
          provide: EventStoreService,
          useValue: mockEventStoreService,
        },
      ],
    }).compile();

    handler = module.get<DeductCoinsHandler>(DeductCoinsHandler);
    eventStoreService = module.get(EventStoreService) as jest.Mocked<EventStoreService>;
  });

  afterEach(async () => {
    jest.clearAllMocks();
    await module.close();
  });

  describe('execute', () => {
    it('should deduct coins from an existing account', async () => {
      // Arrange
      const accountId = 'test-account-123';
      const amount = 30;
      const command = new DeductCoinsCommand(accountId, amount);

      const existingEvents: AccountDomainEvent[] = [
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

      eventStoreService.getEvents.mockResolvedValue(existingEvents);
      eventStoreService.saveEventsTransaction.mockResolvedValue();

      // Act
      await handler.execute(command);

      // Assert
      expect(eventStoreService.getEvents).toHaveBeenCalledWith(accountId);
      expect(eventStoreService.saveEventsTransaction).toHaveBeenCalledWith([
        {
          aggregateId: accountId,
          events: expect.arrayContaining([
            expect.objectContaining({
              eventType: 'CoinsDeducted',
              payload: expect.objectContaining({
                accountId,
                amount,
                newBalance: 70,
                previousBalance: 100,
              }),
            }),
          ]),
        },
      ]);
    });

    it('should handle multiple deductions correctly', async () => {
      // Arrange
      const accountId = 'account-789';
      const amount = 25;
      const command = new DeductCoinsCommand(accountId, amount);

      const existingEvents: AccountDomainEvent[] = [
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
      ];

      eventStoreService.getEvents.mockResolvedValue(existingEvents);
      eventStoreService.saveEventsTransaction.mockResolvedValue();

      // Act
      await handler.execute(command);

      // Assert
      expect(eventStoreService.getEvents).toHaveBeenCalledWith(accountId);
      expect(eventStoreService.saveEventsTransaction).toHaveBeenCalledTimes(1);

      const savedEvents = (eventStoreService.saveEventsTransaction.mock.calls[0][0] as any)[0].events;
      expect(savedEvents).toHaveLength(1);
      expect(savedEvents[0]).toMatchObject({
        eventType: 'CoinsDeducted',
        payload: expect.objectContaining({
          accountId,
          amount,
          newBalance: 125,
          previousBalance: 150,
        }),
      });
    });

    it('should throw an error when deducting from a new account with zero balance', async () => {
      // Arrange
      const accountId = 'new-account-456';
      const amount = 50;
      const command = new DeductCoinsCommand(accountId, amount);

      eventStoreService.getEvents.mockResolvedValue([]);

      // Act & Assert
      await expect(handler.execute(command)).rejects.toThrow('Insufficient coins');
      expect(eventStoreService.saveEventsTransaction).not.toHaveBeenCalled();
    });

    it('should throw an error when deducting more than available balance', async () => {
      // Arrange
      const accountId = 'account-insufficient';
      const amount = 150;
      const command = new DeductCoinsCommand(accountId, amount);

      const existingEvents: AccountDomainEvent[] = [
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
      ];

      eventStoreService.getEvents.mockResolvedValue(existingEvents);

      // Act & Assert
      await expect(handler.execute(command)).rejects.toThrow('Insufficient coins');
      expect(eventStoreService.saveEventsTransaction).not.toHaveBeenCalled();
    });

    it('should throw an error if amount is negative', async () => {
      // Arrange
      const accountId = 'account-negative';
      const amount = -50;
      const command = new DeductCoinsCommand(accountId, amount);

      const existingEvents: AccountDomainEvent[] = [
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
      ];

      eventStoreService.getEvents.mockResolvedValue(existingEvents);

      // Act & Assert
      await expect(handler.execute(command)).rejects.toThrow('Invalid amount');
      expect(eventStoreService.saveEventsTransaction).not.toHaveBeenCalled();
    });

    it('should throw an error if amount is zero', async () => {
      // Arrange
      const accountId = 'account-zero';
      const amount = 0;
      const command = new DeductCoinsCommand(accountId, amount);

      const existingEvents: AccountDomainEvent[] = [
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
      ];

      eventStoreService.getEvents.mockResolvedValue(existingEvents);

      // Act & Assert
      await expect(handler.execute(command)).rejects.toThrow('Invalid amount');
      expect(eventStoreService.saveEventsTransaction).not.toHaveBeenCalled();
    });

    it('should propagate EventStore errors', async () => {
      // Arrange
      const accountId = 'account-error';
      const amount = 50;
      const command = new DeductCoinsCommand(accountId, amount);
      const error = new Error('EventStore connection failed');

      eventStoreService.getEvents.mockRejectedValue(error);

      // Act & Assert
      await expect(handler.execute(command)).rejects.toThrow('EventStore connection failed');
      expect(eventStoreService.saveEventsTransaction).not.toHaveBeenCalled();
    });

    it('should handle concurrent modification correctly', async () => {
      // Arrange
      const accountId = 'account-concurrent';
      const amount = 30;
      const command = new DeductCoinsCommand(accountId, amount);

      const existingEvents: AccountDomainEvent[] = [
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
      ];

      eventStoreService.getEvents.mockResolvedValue(existingEvents);
      eventStoreService.saveEventsTransaction.mockResolvedValue();

      // Act
      await handler.execute(command);

      // Assert
      expect(eventStoreService.getEvents).toHaveBeenCalledWith(accountId);

      const savedEvents = (eventStoreService.saveEventsTransaction.mock.calls[0][0] as any)[0].events;
      expect(savedEvents[0].version).toBe(2);
    });

    it('should create valid CoinsDeducted event with all required fields', async () => {
      // Arrange
      const accountId = 'account-event-structure';
      const amount = 40;
      const command = new DeductCoinsCommand(accountId, amount);

      const existingEvents: AccountDomainEvent[] = [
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
      ];

      eventStoreService.getEvents.mockResolvedValue(existingEvents);
      eventStoreService.saveEventsTransaction.mockResolvedValue();

      // Act
      await handler.execute(command);

      // Assert
      const savedEvents = (eventStoreService.saveEventsTransaction.mock.calls[0][0] as any)[0].events;
      expect(savedEvents[0]).toEqual(
        expect.objectContaining({
          aggregateId: accountId,
          eventType: 'CoinsDeducted',
          version: 2,
          timestamp: expect.any(Date),
          payload: expect.objectContaining({
            accountId,
            aggregateId: accountId,
            amount,
            previousBalance: 100,
            newBalance: 60,
            timestamp: expect.any(Date),
          }),
        }),
      );
    });

    it('should be registered as a command handler in NestJS', () => {
      // Assert
      expect(handler).toBeDefined();
      expect(handler).toBeInstanceOf(DeductCoinsHandler);
    });
  });
});