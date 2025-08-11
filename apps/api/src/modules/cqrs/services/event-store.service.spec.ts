import { Test, TestingModule } from '@nestjs/testing';
import { DomainEvent } from '../base/base.aggregate';
import { ConcurrencyConflictError } from '../cqrs-errors';
import { EventStoreService } from './event-store.service';

interface EventStoreInstance {
  init: (callback: (err?: Error) => void) => void;
  // Add other methods as needed
}

// Helper function to create DomainEvent
function createDomainEvent(
  aggregateId: string,
  eventType: string,
  payload: Record<string, unknown> = {},
  version = 0,
): DomainEvent {
  return {
    aggregateId,
    eventType,
    payload,
    version,
    timestamp: new Date(),
  };
}

// Helper function to create multiple DomainEvents
function createDomainEvents(
  aggregateId: string,
  events: Array<{ eventType: string; payload?: Record<string, unknown>; version?: number }>,
): DomainEvent[] {
  return events.map(({ eventType, payload = {}, version = 0 }) =>
    createDomainEvent(aggregateId, eventType, payload, version),
  );
}

describe('EventStoreService', () => {
  let service: EventStoreService;
  let eventStoreInstance: EventStoreInstance;

  beforeEach(async () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const EventStore = require('eventstore');
    eventStoreInstance = new EventStore({ type: 'inmemory' });

    await new Promise<void>((resolve, reject) => {
      eventStoreInstance.init((err?: Error) => (err ? reject(err) : resolve()));
    });

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EventStoreService,
        {
          provide: 'EVENT_STORE',
          useValue: Promise.resolve(eventStoreInstance),
        },
      ],
    }).compile();

    service = module.get<EventStoreService>(EventStoreService);
  });

  describe('getEvents', () => {
    it('should return empty array for non-existent aggregate', async () => {
      const result = await service.getEvents('non-existent-aggregate');
      expect(result).toEqual([]);
    });

    it('should return events after saving them', async () => {
      const aggregateId = 'test-aggregate-123';
      const testEvents = createDomainEvents(aggregateId, [{ eventType: 'TestEvent', payload: { data: 'test-data' } }]);

      // Save events first
      await service.saveEvents(aggregateId, testEvents);

      // Retrieve events
      const result = await service.getEvents(aggregateId);
      expect(result).toHaveLength(1);
      expect(result[0].aggregateId).toBe(aggregateId);
      expect(result[0].payload.eventType).toBe('TestEvent');
      expect(result[0].payload.payload.data).toBe('test-data');
    });
  });

  describe('saveEvents', () => {
    it('should save events and make them retrievable', async () => {
      const aggregateId = 'save-test-aggregate';
      const events = createDomainEvents(aggregateId, [
        { eventType: 'TestEvent', payload: { data: 'test-data' } }, // First event for new aggregate (expects current version -1)
      ]);

      await service.saveEvents(aggregateId, events);

      // Verify the events are actually saved
      const retrievedEvents = await service.getEvents(aggregateId);
      expect(retrievedEvents).toHaveLength(1);
      expect(retrievedEvents[0].payload.eventType).toBe('TestEvent');
    });

    it('should handle empty events array without error', async () => {
      // This should complete without throwing
      await expect(service.saveEvents('test-aggregate', [])).resolves.toBeUndefined();
    });

    it('should handle multiple events for same aggregate', async () => {
      const aggregateId = 'multi-event-aggregate';
      const events = createDomainEvents(aggregateId, [
        { eventType: 'Event1', payload: { data: '1' }, version: 0 },
        { eventType: 'Event2', payload: { data: '2' }, version: 1 },
      ]);

      await service.saveEvents(aggregateId, events);

      const retrievedEvents = await service.getEvents(aggregateId);
      expect(retrievedEvents).toHaveLength(2);
      expect(retrievedEvents[0].payload.eventType).toBe('Event1');
      expect(retrievedEvents[1].payload.eventType).toBe('Event2');
    });

    it('should reject events with outdated expected version', async () => {
      const aggregateId = 'version-mismatch-aggregate';

      // Save initial events sequentially (corrected versions)
      const event1 = createDomainEvents(aggregateId, [{ eventType: 'Event1', payload: { step: 1 }, version: 0 }]);
      await service.saveEvents(aggregateId, event1); // expects -1
      const event2 = createDomainEvents(aggregateId, [{ eventType: 'Event2', payload: { step: 2 }, version: 1 }]);
      await service.saveEvents(aggregateId, event2); // expects 0

      const currentEvents = await service.getEvents(aggregateId);
      expect(currentEvents).toHaveLength(2);

      // Try to save an event with an outdated expected version
      // This event expects the aggregate to be at version 0 (version 1 - 1)
      // But the aggregate is actually at version 1
      const outdatedEvent = createDomainEvents(aggregateId, [
        { eventType: 'OutdatedEvent', payload: { step: 'outdated' }, version: 1 },
      ]);

      await expect(service.saveEvents(aggregateId, outdatedEvent)).rejects.toThrow(ConcurrencyConflictError);
    });

    it('should handle new aggregate creation with correct version', async () => {
      const aggregateId = 'new-aggregate';

      // For new stream (current version -1), first event should expect version -1
      // So if first event is version 0, it expects current version -1 (0 - 1 = -1) ✓
      const createdEvent = createDomainEvents(aggregateId, [{ eventType: 'Created', payload: { name: 'new' } }]);
      await service.saveEvents(aggregateId, createdEvent);

      const events = await service.getEvents(aggregateId);
      expect(events).toHaveLength(1);
      expect(events[0].payload.eventType).toBe('Created');
    });

    it('should reject new aggregate with wrong initial version', async () => {
      const aggregateId = 'wrong-initial-version';

      // Trying to create aggregate with version 1 (expects current version 0)
      // But new stream has current version -1, so this should fail
      const wrongVersionEvent = createDomainEvents(aggregateId, [
        { eventType: 'Created', payload: { name: 'wrong' }, version: 1 },
      ]);

      await expect(service.saveEvents(aggregateId, wrongVersionEvent)).rejects.toThrow(ConcurrencyConflictError);
    });
  });

  describe('saveEventsTransaction', () => {
    it('should skip when no operations have events', async () => {
      const operations = [
        { aggregateId: 'test-1', events: [] },
        { aggregateId: 'test-2', events: [] },
      ];

      // Should not throw and complete successfully
      await expect(service.saveEventsTransaction(operations)).resolves.toBeUndefined();
    });

    it('should successfully save single event transaction', async () => {
      const aggregateId = 'transaction-test-456';
      const testEvents = createDomainEvents(aggregateId, [
        { eventType: 'UserCreated', payload: { name: 'John Doe', email: 'john@example.com' } }, // First event for new aggregate
      ]);

      await service.saveEventsTransaction([{ aggregateId, events: testEvents }]);

      // Verify the event was saved
      const savedEvents = await service.getEvents(aggregateId);
      expect(savedEvents).toHaveLength(1);
      expect(savedEvents[0].payload.eventType).toBe('UserCreated');
      expect(savedEvents[0].payload.payload.name).toBe('John Doe');
    });

    it('should handle multiple aggregates in single transaction', async () => {
      const operations = [
        {
          aggregateId: 'aggregate-1',
          events: createDomainEvents('aggregate-1', [
            { eventType: 'Event1', payload: { data: 'data1' } }, // First event for new aggregate
          ]),
        },
        {
          aggregateId: 'aggregate-2',
          events: createDomainEvents('aggregate-2', [
            { eventType: 'Event2', payload: { data: 'data2' } }, // First event for new aggregate
          ]),
        },
      ];

      await service.saveEventsTransaction(operations);

      const events1 = await service.getEvents('aggregate-1');
      const events2 = await service.getEvents('aggregate-2');

      expect(events1).toHaveLength(1);
      expect(events2).toHaveLength(1);
      expect(events1[0].payload.eventType).toBe('Event1');
      expect(events2[0].payload.eventType).toBe('Event2');
    });

    it('should attempt transaction rollback on failure', async () => {
      const aggregateId1 = 'rollback-test-1';
      const aggregateId2 = 'rollback-test-2';

      // First save some initial events
      const initialEvent = createDomainEvents(aggregateId1, [{ eventType: 'Initial1' }]);
      await service.saveEventsTransaction([
        {
          aggregateId: aggregateId1,
          events: initialEvent,
        },
      ]);

      const initialEvents1 = await service.getEvents(aggregateId1);
      expect(initialEvents1).toHaveLength(1);

      // Create a scenario that will fail during transaction by using invalid version
      const updateEvent = createDomainEvents(aggregateId1, [
        { eventType: 'Update1', version: 0 }, // Should be version 1
      ]);
      const newEvent = createDomainEvents(aggregateId2, [{ eventType: 'New2' }]);
      const operations = [
        { aggregateId: aggregateId1, events: updateEvent },
        { aggregateId: aggregateId2, events: newEvent },
      ];

      // This should fail due to version conflict on first operation
      await expect(service.saveEventsTransaction(operations)).rejects.toThrow(ConcurrencyConflictError);

      // The second aggregate should not have been created due to rollback
      const finalEvents2 = await service.getEvents(aggregateId2);
      expect(finalEvents2).toHaveLength(0); // This aggregate should not have been created
    });

    it('should handle version conflicts in transactions', async () => {
      const aggregateId = 'transaction-version-conflict';

      // Save initial state (corrected version)
      const initialEvents = createDomainEvents(aggregateId, [{ eventType: 'Initial', payload: { counter: 0 } }]);
      await service.saveEventsTransaction([{ aggregateId, events: initialEvents }]);

      // Simulate concurrent transaction attempts with same expected version
      const incrementEvents = createDomainEvents(aggregateId, [
        { eventType: 'Increment', payload: { counter: 1 }, version: 1 },
      ]);
      const decrementEvents = createDomainEvents(aggregateId, [
        { eventType: 'Decrement', payload: { counter: -1 }, version: 1 },
      ]); // Same version - should conflict

      const operation1 = [{ aggregateId, events: incrementEvents }];
      const operation2 = [{ aggregateId, events: decrementEvents }];

      // First operation should succeed
      await service.saveEventsTransaction(operation1);

      // Second operation should fail due to version conflict
      await expect(service.saveEventsTransaction(operation2)).rejects.toThrow(ConcurrencyConflictError);

      const events = await service.getEvents(aggregateId);
      expect(events.length).toBe(2); // Initial + Increment only
      expect(events[0].payload.eventType).toBe('Initial');
      expect(events[1].payload.eventType).toBe('Increment');
    });

    it('should handle transaction with mixed version scenarios', async () => {
      const agg1 = 'mixed-version-agg1';
      const agg2 = 'mixed-version-agg2';

      // Setup initial state for first aggregate (corrected version)
      const setupEvents = createDomainEvents(agg1, [{ eventType: 'Setup1' }]);
      await service.saveEventsTransaction([{ aggregateId: agg1, events: setupEvents }]);

      // Transaction with mixed scenarios:
      // - Update existing aggregate (version continuation)
      // - Create new aggregate (version 0)
      const updateEvents = createDomainEvents(agg1, [
        { eventType: 'Update1', payload: { step: 2 }, version: 1 }, // Second event
      ]);
      const createEvents = createDomainEvents(agg2, [
        { eventType: 'Create2', payload: { step: 1 } }, // First event for new aggregate
      ]);

      const mixedOperations = [
        { aggregateId: agg1, events: updateEvents },
        { aggregateId: agg2, events: createEvents },
      ];

      await service.saveEventsTransaction(mixedOperations);

      const events1 = await service.getEvents(agg1);
      const events2 = await service.getEvents(agg2);

      expect(events1).toHaveLength(2);
      expect(events2).toHaveLength(1);
      expect(events1[1].payload.eventType).toBe('Update1');
      expect(events2[0].payload.eventType).toBe('Create2');
    });
  });

  describe('getEventStore', () => {
    it('should return the event store instance', async () => {
      const result = await service.getEventStore();
      expect(result).toBe(eventStoreInstance);
    });
  });

  describe('concurrency and versioning edge cases', () => {
    it('should demonstrate EventStore version behavior', async () => {
      const aggregateId = 'version-behavior-test';

      // Save first event (corrected version)
      const firstEvent = createDomainEvents(aggregateId, [{ eventType: 'First', payload: { order: 1 } }]);
      await service.saveEvents(aggregateId, firstEvent);

      // Save second event with explicit version
      const secondEvent = createDomainEvents(aggregateId, [{ eventType: 'Second', payload: { order: 2 }, version: 1 }]);
      await service.saveEvents(aggregateId, secondEvent);

      // Test what happens with duplicate version (should fail due to conflict)
      const duplicateEvent = createDomainEvents(aggregateId, [
        { eventType: 'Duplicate', payload: { order: 'dup' }, version: 1 },
      ]);
      await expect(service.saveEvents(aggregateId, duplicateEvent)).rejects.toThrow(ConcurrencyConflictError);

      const events = await service.getEvents(aggregateId);
      expect(events.length).toBe(2); // Only the first two should be saved
    });

    it('should show stream revision progression', async () => {
      const aggregateId = 'stream-revision-test';

      // Add events one by one and check stream revisions
      const event1 = createDomainEvents(aggregateId, [{ eventType: 'Event1', payload: { data: '1' } }]);
      await service.saveEvents(aggregateId, event1);

      let events = await service.getEvents(aggregateId);
      expect(events).toHaveLength(1);
      let firstRevision = 0;
      if ('streamRevision' in events[0] && typeof events[0].streamRevision === 'number') {
        firstRevision = events[0].streamRevision;
      }

      const event2 = createDomainEvents(aggregateId, [{ eventType: 'Event2', payload: { data: '2' }, version: 1 }]);
      await service.saveEvents(aggregateId, event2);

      events = await service.getEvents(aggregateId);
      expect(events).toHaveLength(2);
      let secondRevision = 0;
      if ('streamRevision' in events[1] && typeof events[1].streamRevision === 'number') {
        secondRevision = events[1].streamRevision;
      }

      // Stream revision should progress
      expect(secondRevision).toBeGreaterThan(firstRevision);
    });

    it('should handle concurrent stream access', async () => {
      const aggregateId = 'concurrent-access-test';

      // Simulate concurrent operations without version conflicts
      // Only the first one will succeed, others will fail due to version conflicts
      const promises = Array.from({ length: 5 }, (_, i) => {
        const concurrentEvent = createDomainEvents(aggregateId, [
          { eventType: `ConcurrentEvent${i}`, payload: { order: i } }, // All trying to be the first event - only one will succeed
        ]);
        return service.saveEvents(aggregateId, concurrentEvent).catch(() => {
          // Ignore version conflicts for this test
          return Promise.resolve();
        });
      });

      // All operations should complete (some with errors caught)
      await Promise.all(promises);

      const events = await service.getEvents(aggregateId);
      expect(events.length).toBe(1); // Only one should succeed
    });
  });

  describe('end-to-end scenarios', () => {
    it('should handle complete aggregate lifecycle', async () => {
      const aggregateId = 'lifecycle-aggregate';

      // Create (corrected versions)
      await service.saveEventsTransaction([
        {
          aggregateId,
          events: createDomainEvents(aggregateId, [
            { eventType: 'AggregateCreated', payload: { name: 'Test Aggregate' } }, // First event
          ]),
        },
      ]);

      // Update
      await service.saveEventsTransaction([
        {
          aggregateId,
          events: createDomainEvents(aggregateId, [
            { eventType: 'AggregateUpdated', payload: { name: 'Updated Aggregate', status: 'active' }, version: 1 }, // Second event
          ]),
        },
      ]);

      // Archive
      await service.saveEventsTransaction([
        {
          aggregateId,
          events: createDomainEvents(aggregateId, [
            { eventType: 'AggregateArchived', payload: { reason: 'No longer needed' }, version: 2 }, // Third event
          ]),
        },
      ]);

      // Verify all events in order
      const allEvents = await service.getEvents(aggregateId);
      expect(allEvents).toHaveLength(3);
      expect(allEvents[0].payload.eventType).toBe('AggregateCreated');
      expect(allEvents[1].payload.eventType).toBe('AggregateUpdated');
      expect(allEvents[2].payload.eventType).toBe('AggregateArchived');
    });
  });
});
