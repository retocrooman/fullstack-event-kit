import { BaseAggregate, DomainEvent } from '../../../cqrs/base/base.aggregate';
import {
  AccountNotFoundError,
  InsufficientCoinsError,
  InvalidAmountError,
  InvalidTransferError,
} from '../account-errors';
import { CoinsAddedEvent, CoinsDeductedEvent, CoinsReceivedEvent, CoinsTransferredEvent } from '../account-events';

export interface AccountState {
  readonly id: string;
  readonly coins: number;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export class AccountAggregate extends BaseAggregate {
  private state: AccountState | null = null;

  constructor(id: string) {
    super(id);
  }

  get accountState(): AccountState | null {
    return this.state;
  }

  get coins(): number {
    return this.state?.coins ?? 0;
  }

  get exists(): boolean {
    return this.state !== null;
  }

  private ensureAccountExists(accountId: string): void {
    if (!this.state) {
      const now = new Date();
      this.state = {
        id: accountId,
        coins: 0,
        createdAt: now,
        updatedAt: now,
      };
    }
  }

  private validateAmount(amount: number, operation: string): void {
    if (amount <= 0) {
      throw new InvalidAmountError(amount, `${operation} amount must be positive`);
    }
  }

  private validateSufficientBalance(amount: number): void {
    const currentBalance = this.coins;
    if (currentBalance < amount) {
      throw new InsufficientCoinsError(currentBalance, amount);
    }
  }

  // Command Handlers
  addCoins(payload: { accountId: string; amount: number }): void {
    this.ensureAccountExists(payload.accountId);
    this.validateAmount(payload.amount, 'add');

    const previousBalance = this.coins;
    const event: Record<string, unknown> = {
      accountId: payload.accountId,
      amount: payload.amount,
      previousBalance,
      newBalance: previousBalance + payload.amount,
      timestamp: new Date(),
    };

    this.emitEvent('CoinsAdded', event);
  }

  deductCoins(payload: { accountId: string; amount: number }): void {
    this.ensureAccountExists(payload.accountId);
    this.validateAmount(payload.amount, 'deduct');
    this.validateSufficientBalance(payload.amount);

    const previousBalance = this.coins;
    const event: Record<string, unknown> = {
      accountId: payload.accountId,
      amount: payload.amount,
      previousBalance,
      newBalance: previousBalance - payload.amount,
      timestamp: new Date(),
    };

    this.emitEvent('CoinsDeducted', event);
  }

  receiveCoins(payload: { accountId: string; fromAccountId: string; amount: number }): void {
    this.ensureAccountExists(payload.accountId);
    this.validateAmount(payload.amount, 'receive');

    const previousBalance = this.coins;
    const event: Record<string, unknown> = {
      accountId: payload.accountId,
      fromAccountId: payload.fromAccountId,
      amount: payload.amount,
      previousBalance,
      newBalance: previousBalance + payload.amount,
      timestamp: new Date(),
    };

    this.emitEvent('CoinsReceived', event);
  }

  transferCoins(payload: { fromAccountId: string; toAccountId: string; amount: number }): void {
    // For transfers, FROM account must exist - cannot transfer from non-existent account
    if (!this.exists) {
      throw new AccountNotFoundError(payload.fromAccountId);
    }

    if (payload.fromAccountId === payload.toAccountId) {
      throw new InvalidTransferError('cannot transfer to the same account');
    }

    this.validateAmount(payload.amount, 'transfer');
    this.validateSufficientBalance(payload.amount);

    // Calculate new balance for the event
    const previousBalance = this.coins;
    const newBalance = previousBalance - payload.amount;

    const event: Record<string, unknown> = {
      fromAccountId: payload.fromAccountId,
      toAccountId: payload.toAccountId,
      amount: payload.amount,
      previousBalance,
      newBalance,
      timestamp: new Date(),
    };

    this.emitEvent('CoinsTransferred', event);
  }

  // Event Handlers (State Mutations)
  private onCoinsAdded(event: CoinsAddedEvent['payload']): void {
    if (!this.state) {
      // Create state if loading from history
      const now = event.timestamp || new Date();
      this.state = {
        id: event.accountId,
        coins: 0,
        createdAt: now,
        updatedAt: now,
      };
    }

    this.state = {
      ...this.state,
      coins: event.newBalance,
      updatedAt: event.timestamp,
    };
  }

  private onCoinsDeducted(event: CoinsDeductedEvent['payload']): void {
    if (!this.state) {
      // Create state if loading from history
      const now = event.timestamp || new Date();
      this.state = {
        id: event.accountId,
        coins: 0,
        createdAt: now,
        updatedAt: now,
      };
    }

    this.state = {
      ...this.state,
      coins: event.newBalance,
      updatedAt: event.timestamp,
    };
  }

  private onCoinsReceived(event: CoinsReceivedEvent['payload']): void {
    if (!this.state) {
      // Create state if loading from history
      const now = event.timestamp || new Date();
      this.state = {
        id: event.accountId,
        coins: 0,
        createdAt: now,
        updatedAt: now,
      };
    }

    this.state = {
      ...this.state,
      coins: event.newBalance,
      updatedAt: event.timestamp,
    };
  }

  private onCoinsTransferred(event: CoinsTransferredEvent['payload']): void {
    if (!this.state) {
      // Create state for the aggregate if it doesn't exist
      // This happens when loading events from history
      const now = event.timestamp || new Date();
      this.state = {
        id: event.fromAccountId,
        coins: 0,
        createdAt: now,
        updatedAt: now,
      };
    }

    // Only update the FROM account state in this aggregate
    if (this.state.id === event.fromAccountId) {
      this.state = {
        ...this.state,
        coins: event.newBalance,
        updatedAt: event.timestamp,
      };
    }
  }

  protected applyEvent(event: DomainEvent, isNew: boolean): void {
    const eventPayload = event.payload;

    const eventHandlers: Record<string, (payload: unknown) => void> = {
      CoinsAdded: payload => this.onCoinsAdded(payload as CoinsAddedEvent['payload']),
      CoinsDeducted: payload => this.onCoinsDeducted(payload as CoinsDeductedEvent['payload']),
      CoinsReceived: payload => this.onCoinsReceived(payload as CoinsReceivedEvent['payload']),
      CoinsTransferred: payload => this.onCoinsTransferred(payload as CoinsTransferredEvent['payload']),
    };

    const handler = eventHandlers[event.eventType];
    if (handler) {
      handler(eventPayload);
    } else {
      console.warn(`Unknown event type: ${event.eventType}`);
    }
  }
}
