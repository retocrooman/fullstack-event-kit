import { CqrsModule } from '@nestjs/cqrs';
import { Test, TestingModule } from '@nestjs/testing';
import { EventStoreService } from '../../../../cqrs/services/event-store.service';
import { AccountDomainEvent } from '../../../domain/account-events';
import { AddCoinsCommand } from '../../commands/account.commands';
import { AddCoinsHandler } from './add-coins.handler';

describe('AddCoinsHandler', () => {
  let module: TestingModule;
  let handler: AddCoinsHandler;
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
        AddCoinsHandler,
        {
          provide: EventStoreService,
          useValue: mockEventStoreService,
        },
      ],
    }).compile();

    handler = module.get<AddCoinsHandler>(AddCoinsHandler);
    eventStoreService = module.get(EventStoreService) as jest.Mocked<EventStoreService>;
  });

  afterEach(async () => {
    jest.clearAllMocks();
    await module.close();
  });

  describe('execute', () => {
    it('should add coins to an existing account', async () => {
      // Arrange
      const accountId = 'test-account-123';
      const amount = 100;
      const command = new AddCoinsCommand(accountId, amount);

      const existingEvents: AccountDomainEvent[] = [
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
              eventType: 'CoinsAdded',
              payload: expect.objectContaining({
                accountId,
                amount,
                newBalance: 150,
                previousBalance: 50,
              }),
            }),
          ]),
        },
      ]);
    });

    it('should add coins to a new account', async () => {
      // Arrange
      const accountId = 'new-account-456';
      const amount = 200;
      const command = new AddCoinsCommand(accountId, amount);

      eventStoreService.getEvents.mockResolvedValue([]);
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
              eventType: 'CoinsAdded',
              payload: expect.objectContaining({
                accountId,
                amount,
                newBalance: 200,
                previousBalance: 0,
              }),
            }),
          ]),
        },
      ]);
    });

    it('should handle multiple coin additions correctly', async () => {
      // Arrange
      const accountId = 'account-789';
      const amount = 75;
      const command = new AddCoinsCommand(accountId, amount);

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
        eventType: 'CoinsAdded',
        payload: expect.objectContaining({
          accountId,
          amount,
          newBalance: 225,
          previousBalance: 150,
        }),
      });
    });

    it('should throw an error if amount is negative', async () => {
      // Arrange
      const accountId = 'account-negative';
      const amount = -50;
      const command = new AddCoinsCommand(accountId, amount);

      eventStoreService.getEvents.mockResolvedValue([]);

      // Act & Assert
      await expect(handler.execute(command)).rejects.toThrow('Invalid amount');
      expect(eventStoreService.saveEventsTransaction).not.toHaveBeenCalled();
    });

    it('should throw an error if amount is zero', async () => {
      // Arrange
      const accountId = 'account-zero';
      const amount = 0;
      const command = new AddCoinsCommand(accountId, amount);

      eventStoreService.getEvents.mockResolvedValue([]);

      // Act & Assert
      await expect(handler.execute(command)).rejects.toThrow('Invalid amount');
      expect(eventStoreService.saveEventsTransaction).not.toHaveBeenCalled();
    });

    it('should propagate EventStore errors', async () => {
      // Arrange
      const accountId = 'account-error';
      const amount = 100;
      const command = new AddCoinsCommand(accountId, amount);
      const error = new Error('EventStore connection failed');

      eventStoreService.getEvents.mockRejectedValue(error);

      // Act & Assert
      await expect(handler.execute(command)).rejects.toThrow('EventStore connection failed');
      expect(eventStoreService.saveEventsTransaction).not.toHaveBeenCalled();
    });

    it('should handle concurrent modification correctly', async () => {
      // Arrange
      const accountId = 'account-concurrent';
      const amount = 50;
      const command = new AddCoinsCommand(accountId, amount);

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

    it('should create valid CoinsAdded event with all required fields', async () => {
      // Arrange
      const accountId = 'account-event-structure';
      const amount = 100;
      const command = new AddCoinsCommand(accountId, amount);

      eventStoreService.getEvents.mockResolvedValue([]);
      eventStoreService.saveEventsTransaction.mockResolvedValue();

      // Act
      await handler.execute(command);

      // Assert
      const savedEvents = (eventStoreService.saveEventsTransaction.mock.calls[0][0] as any)[0].events;
      expect(savedEvents[0]).toEqual(
        expect.objectContaining({
          aggregateId: accountId,
          eventType: 'CoinsAdded',
          version: 1,
          timestamp: expect.any(Date),
          payload: expect.objectContaining({
            accountId,
            aggregateId: accountId,
            amount,
            previousBalance: 0,
            newBalance: amount,
            timestamp: expect.any(Date),
          }),
        }),
      );
    });

    it('should be registered as a command handler in NestJS', () => {
      // Assert
      expect(handler).toBeDefined();
      expect(handler).toBeInstanceOf(AddCoinsHandler);
    });
  });
});
