import { DomainEvent } from '../../../cqrs/base/base.aggregate';
import {
  AccountNotFoundError,
  InsufficientCoinsError,
  InvalidAmountError,
  InvalidTransferError,
} from '../account-errors';
import { AccountAggregate } from './account.aggregate';

describe('AccountAggregate', () => {
  let aggregate: AccountAggregate;
  const accountId = 'test-account-123';

  beforeEach(() => {
    aggregate = new AccountAggregate(accountId);
  });

  describe('Initial State', () => {
    it('should have null state initially', () => {
      expect(aggregate.accountState).toBeNull();
      expect(aggregate.coins).toBe(0);
      expect(aggregate.exists).toBe(false);
    });

    it('should have correct aggregate ID', () => {
      expect(aggregate.getId()).toBe(accountId);
    });

    it('should have version 0 initially', () => {
      expect(aggregate.getVersion()).toBe(-1);
    });
  });

  describe('AddCoins', () => {
    it('should create account if not exists and add coins', () => {
      aggregate.addCoins({ accountId, amount: 100 });

      expect(aggregate.exists).toBe(true);
      expect(aggregate.coins).toBe(100);
      expect(aggregate.accountState?.id).toBe(accountId);
      expect(aggregate.accountState?.createdAt).toBeInstanceOf(Date);
      expect(aggregate.accountState?.updatedAt).toBeInstanceOf(Date);
    });

    it('should add coins to existing account', () => {
      aggregate.addCoins({ accountId, amount: 100 });
      aggregate.addCoins({ accountId, amount: 50 });

      expect(aggregate.coins).toBe(150);
    });

    it('should emit CoinsAdded event', () => {
      aggregate.addCoins({ accountId, amount: 100 });

      const events = aggregate.getDomainEvents();
      expect(events).toHaveLength(1);
      expect(events[0].eventType).toBe('CoinsAdded');
      expect(events[0].payload).toMatchObject({
        accountId,
        amount: 100,
        previousBalance: 0,
        newBalance: 100,
      });
    });

    it('should throw error for zero amount', () => {
      expect(() => aggregate.addCoins({ accountId, amount: 0 })).toThrow(InvalidAmountError);
    });

    it('should throw error for negative amount', () => {
      expect(() => aggregate.addCoins({ accountId, amount: -50 })).toThrow(InvalidAmountError);
    });
  });

  describe('DeductCoins', () => {
    beforeEach(() => {
      aggregate.addCoins({ accountId, amount: 100 });
      aggregate.markEventsAsCommitted();
    });

    it('should deduct coins from account', () => {
      aggregate.deductCoins({ accountId, amount: 30 });

      expect(aggregate.coins).toBe(70);
    });

    it('should emit CoinsDeducted event', () => {
      aggregate.deductCoins({ accountId, amount: 30 });

      const events = aggregate.getDomainEvents();
      expect(events).toHaveLength(1);
      expect(events[0].eventType).toBe('CoinsDeducted');
      expect(events[0].payload).toMatchObject({
        accountId,
        amount: 30,
        previousBalance: 100,
        newBalance: 70,
      });
    });

    it('should throw error for insufficient balance', () => {
      expect(() => aggregate.deductCoins({ accountId, amount: 150 })).toThrow(InsufficientCoinsError);
    });

    it('should throw error for zero amount', () => {
      expect(() => aggregate.deductCoins({ accountId, amount: 0 })).toThrow(InvalidAmountError);
    });

    it('should throw error for negative amount', () => {
      expect(() => aggregate.deductCoins({ accountId, amount: -50 })).toThrow(InvalidAmountError);
    });

    it('should create account if not exists before deducting', () => {
      const newAggregate = new AccountAggregate('new-account');

      // Account is created with 0 balance, so deduction will fail
      expect(() => newAggregate.deductCoins({ accountId: 'new-account', amount: 10 })).toThrow(InsufficientCoinsError);

      // But account should be created
      expect(newAggregate.exists).toBe(true);
      expect(newAggregate.coins).toBe(0);
    });
  });

  describe('ReceiveCoins', () => {
    it('should receive coins and create account if not exists', () => {
      aggregate.receiveCoins({ accountId, fromAccountId: 'sender-123', amount: 75 });

      expect(aggregate.exists).toBe(true);
      expect(aggregate.coins).toBe(75);
    });

    it('should add received coins to existing balance', () => {
      aggregate.addCoins({ accountId, amount: 100 });
      aggregate.markEventsAsCommitted();

      aggregate.receiveCoins({ accountId, fromAccountId: 'sender-123', amount: 75 });

      expect(aggregate.coins).toBe(175);
    });

    it('should emit CoinsReceived event', () => {
      aggregate.receiveCoins({ accountId, fromAccountId: 'sender-123', amount: 75 });

      const events = aggregate.getDomainEvents();
      expect(events).toHaveLength(1);
      expect(events[0].eventType).toBe('CoinsReceived');
      expect(events[0].payload).toMatchObject({
        accountId,
        fromAccountId: 'sender-123',
        amount: 75,
        previousBalance: 0,
        newBalance: 75,
      });
    });

    it('should throw error for zero amount', () => {
      expect(() => aggregate.receiveCoins({ accountId, fromAccountId: 'sender', amount: 0 })).toThrow(
        InvalidAmountError,
      );
    });

    it('should throw error for negative amount', () => {
      expect(() => aggregate.receiveCoins({ accountId, fromAccountId: 'sender', amount: -50 })).toThrow(
        InvalidAmountError,
      );
    });
  });

  describe('TransferCoins', () => {
    const toAccountId = 'recipient-456';

    beforeEach(() => {
      aggregate.addCoins({ accountId, amount: 100 });
      aggregate.markEventsAsCommitted();
    });

    it('should transfer coins to another account', () => {
      aggregate.transferCoins({ fromAccountId: accountId, toAccountId, amount: 40 });

      expect(aggregate.coins).toBe(60);
    });

    it('should emit CoinsTransferred event', () => {
      aggregate.transferCoins({ fromAccountId: accountId, toAccountId, amount: 40 });

      const events = aggregate.getDomainEvents();
      expect(events).toHaveLength(1);
      expect(events[0].eventType).toBe('CoinsTransferred');
      expect(events[0].payload).toMatchObject({
        fromAccountId: accountId,
        toAccountId,
        amount: 40,
        previousBalance: 100,
        newBalance: 60,
      });
    });

    it('should throw error if account does not exist', () => {
      const newAggregate = new AccountAggregate('non-existent');

      expect(() =>
        newAggregate.transferCoins({
          fromAccountId: 'non-existent',
          toAccountId: 'recipient',
          amount: 50,
        }),
      ).toThrow(AccountNotFoundError);
    });

    it('should throw error for insufficient balance', () => {
      expect(() => aggregate.transferCoins({ fromAccountId: accountId, toAccountId, amount: 150 })).toThrow(
        InsufficientCoinsError,
      );
    });

    it('should throw error for self-transfer', () => {
      expect(() => aggregate.transferCoins({ fromAccountId: accountId, toAccountId: accountId, amount: 50 })).toThrow(
        InvalidTransferError,
      );
    });

    it('should throw error for zero amount', () => {
      expect(() => aggregate.transferCoins({ fromAccountId: accountId, toAccountId, amount: 0 })).toThrow(
        InvalidAmountError,
      );
    });

    it('should throw error for negative amount', () => {
      expect(() => aggregate.transferCoins({ fromAccountId: accountId, toAccountId, amount: -50 })).toThrow(
        InvalidAmountError,
      );
    });
  });

  describe('Event Sourcing', () => {
    it('should rebuild state from events', () => {
      // Create events history
      const events: DomainEvent[] = [
        {
          aggregateId: accountId,
          eventType: 'CoinsAdded',
          payload: {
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
          eventType: 'CoinsDeducted',
          payload: {
            accountId,
            amount: 30,
            previousBalance: 100,
            newBalance: 70,
            timestamp: new Date(),
          },
          version: 1,
          timestamp: new Date(),
        },
        {
          aggregateId: accountId,
          eventType: 'CoinsReceived',
          payload: {
            accountId,
            fromAccountId: 'sender-123',
            amount: 50,
            previousBalance: 70,
            newBalance: 120,
            timestamp: new Date(),
          },
          version: 2,
          timestamp: new Date(),
        },
      ];

      // Load history
      aggregate.loadFromHistory(events);

      // Verify state
      expect(aggregate.coins).toBe(120);
      expect(aggregate.getVersion()).toBe(2);
      expect(aggregate.exists).toBe(true);
    });

    it('should handle transfer events correctly', () => {
      const events: DomainEvent[] = [
        {
          aggregateId: accountId,
          eventType: 'CoinsAdded',
          payload: {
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
          eventType: 'CoinsTransferred',
          payload: {
            fromAccountId: accountId,
            toAccountId: 'recipient-789',
            amount: 75,
            previousBalance: 200,
            newBalance: 125,
            timestamp: new Date(),
          },
          version: 1,
          timestamp: new Date(),
        },
      ];

      aggregate.loadFromHistory(events);

      expect(aggregate.coins).toBe(125); // 200 - 75
      expect(aggregate.getVersion()).toBe(1);
    });

    it('should ignore unknown events', () => {
      const consoleSpy = jest.spyOn(console, 'warn').mockImplementation();

      const events: DomainEvent[] = [
        {
          aggregateId: accountId,
          eventType: 'UnknownEvent',
          payload: { data: 'test' },
          version: 0,
          timestamp: new Date(),
        },
      ];

      aggregate.loadFromHistory(events);

      expect(consoleSpy).toHaveBeenCalledWith('Unknown event type: UnknownEvent');
      expect(aggregate.getVersion()).toBe(0);

      consoleSpy.mockRestore();
    });

    it('should maintain event order and versioning', () => {
      aggregate.addCoins({ accountId, amount: 100 });
      aggregate.deductCoins({ accountId, amount: 30 });
      aggregate.receiveCoins({ accountId, fromAccountId: 'sender', amount: 50 });

      const events = aggregate.getDomainEvents();

      expect(events).toHaveLength(3);
      expect(events[0].version).toBe(0);
      expect(events[1].version).toBe(1);
      expect(events[2].version).toBe(2);

      // Mark events as committed
      aggregate.markEventsAsCommitted();

      expect(aggregate.getVersion()).toBe(2);
      expect(aggregate.getDomainEvents()).toHaveLength(0);
    });
  });

  describe('Complex Scenarios', () => {
    it('should handle multiple operations in sequence', () => {
      // Initial deposit
      aggregate.addCoins({ accountId, amount: 1000 });
      expect(aggregate.coins).toBe(1000);

      // Make a payment
      aggregate.deductCoins({ accountId, amount: 200 });
      expect(aggregate.coins).toBe(800);

      // Receive transfer
      aggregate.receiveCoins({ accountId, fromAccountId: 'friend', amount: 150 });
      expect(aggregate.coins).toBe(950);

      // Transfer to another account
      aggregate.transferCoins({ fromAccountId: accountId, toAccountId: 'merchant', amount: 300 });
      expect(aggregate.coins).toBe(650);

      // Verify all events
      const events = aggregate.getDomainEvents();
      expect(events).toHaveLength(4);
      expect(events.map(e => e.eventType)).toEqual([
        'CoinsAdded',
        'CoinsDeducted',
        'CoinsReceived',
        'CoinsTransferred',
      ]);
    });

    it('should maintain consistency after committing events', () => {
      aggregate.addCoins({ accountId, amount: 500 });
      aggregate.markEventsAsCommitted();

      expect(aggregate.coins).toBe(500);
      expect(aggregate.getVersion()).toBe(0);
      expect(aggregate.getDomainEvents()).toHaveLength(0);

      aggregate.deductCoins({ accountId, amount: 100 });

      expect(aggregate.coins).toBe(400);
      expect(aggregate.getDomainEvents()).toHaveLength(1);
      expect(aggregate.getDomainEvents()[0].version).toBe(1);
    });
  });
});
