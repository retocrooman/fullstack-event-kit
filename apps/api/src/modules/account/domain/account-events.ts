import { DomainEvent } from '../../cqrs/base/base.aggregate';

// Domain Events for Account
export interface CoinsAddedEvent extends DomainEvent {
  eventType: 'CoinsAdded';
  aggregateId: string;
  payload: {
    accountId: string;
    amount: number;
    previousBalance: number;
    newBalance: number;
    timestamp: Date;
  };
}

export interface CoinsDeductedEvent extends DomainEvent {
  eventType: 'CoinsDeducted';
  aggregateId: string;
  payload: {
    accountId: string;
    amount: number;
    previousBalance: number;
    newBalance: number;
    timestamp: Date;
  };
}

export interface CoinsReceivedEvent extends DomainEvent {
  eventType: 'CoinsReceived';
  aggregateId: string;
  payload: {
    accountId: string;
    fromAccountId: string;
    amount: number;
    previousBalance: number;
    newBalance: number;
    timestamp: Date;
  };
}

export interface CoinsTransferredEvent extends DomainEvent {
  eventType: 'CoinsTransferred';
  aggregateId: string;
  payload: {
    fromAccountId: string;
    toAccountId: string;
    amount: number;
    previousBalance: number;
    newBalance: number;
    timestamp: Date;
  };
}

export type AccountDomainEvent = CoinsAddedEvent | CoinsDeductedEvent | CoinsReceivedEvent | CoinsTransferredEvent;
