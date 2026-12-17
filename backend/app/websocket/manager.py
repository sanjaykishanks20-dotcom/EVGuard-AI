"""Event-loop-owned, bounded subscriber queues. Slow clients cannot block replay."""
import asyncio


class SubscriptionManager:
    def __init__(self, queue_size=512, max_clients=8):
        self.queue_size = queue_size
        self.max_clients = max_clients
        self.subscribers: dict[str, set[asyncio.Queue]] = {}

    def subscribe(self, session_id):
        queues = self.subscribers.setdefault(session_id, set())
        if len(queues) >= self.max_clients:
            raise ValueError("Subscriber limit reached")
        queue = asyncio.Queue(maxsize=self.queue_size)
        queues.add(queue)
        return queue

    def unsubscribe(self, session_id, queue):
        queues = self.subscribers.get(session_id)
        if queues is not None:
            queues.discard(queue)
            if not queues:
                self.subscribers.pop(session_id, None)

    def publish(self, session_id, event):
        for queue in tuple(self.subscribers.get(session_id, ())):
            if queue.full():
                # An explicit terminal error replaces the backlog; never silently
                # skip observations while claiming the stream remains complete.
                while not queue.empty():
                    queue.get_nowait()
                queue.put_nowait({"event_type": "error", "session_id": session_id,
                    "mode": "dataset_replay", "generation": event["generation"],
                    "event_sequence": event["event_sequence"], "code": "slow_consumer",
                    "message": "Client fell behind. Reconnect for current status; missed events are not retained."})
                self.unsubscribe(session_id, queue)
            else:
                queue.put_nowait(event)

    def close(self, session_id):
        for queue in tuple(self.subscribers.get(session_id, ())):
            # Put a sentinel after queued final events if space is available.
            if queue.full():
                queue.get_nowait()
            queue.put_nowait(None)
        self.subscribers.pop(session_id, None)
