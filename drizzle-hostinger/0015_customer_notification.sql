ALTER TABLE orders ADD COLUMN customer_notification_status enum('sent','failed','not_configured') NULL;
