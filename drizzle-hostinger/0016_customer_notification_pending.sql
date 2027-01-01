-- Preserve NULL on historical rows; default new orders to an explicit pending receipt.
ALTER TABLE orders MODIFY COLUMN customer_notification_status enum('sent','failed','not_configured','pending') NULL DEFAULT 'pending';
