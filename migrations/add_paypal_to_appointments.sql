-- Add PayPal and consultation payment tracking columns to appointments table
ALTER TABLE appointments
  ADD COLUMN IF NOT EXISTS birth_details TEXT,
  ADD COLUMN IF NOT EXISTS birth_place TEXT,
  ADD COLUMN IF NOT EXISTS consultation_id TEXT,
  ADD COLUMN IF NOT EXISTS property_area_sqft INTEGER,
  ADD COLUMN IF NOT EXISTS amount_inr NUMERIC(10, 2),
  ADD COLUMN IF NOT EXISTS gst_inr NUMERIC(10, 2),
  ADD COLUMN IF NOT EXISTS total_inr NUMERIC(10, 2),
  ADD COLUMN IF NOT EXISTS amount_usd NUMERIC(10, 2),
  ADD COLUMN IF NOT EXISTS exchange_rate NUMERIC(10, 6),
  ADD COLUMN IF NOT EXISTS currency TEXT DEFAULT 'USD',
  ADD COLUMN IF NOT EXISTS payment_provider TEXT DEFAULT 'paypal',
  ADD COLUMN IF NOT EXISTS payment_status TEXT DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS paypal_order_id TEXT,
  ADD COLUMN IF NOT EXISTS paypal_capture_id TEXT,
  ADD COLUMN IF NOT EXISTS paypal_payer_email TEXT,
  ADD COLUMN IF NOT EXISTS payment_failure_reason TEXT,
  ADD COLUMN IF NOT EXISTS paid_at TIMESTAMP WITH TIME ZONE,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_appointments_paypal_order_id ON appointments (paypal_order_id);
CREATE INDEX IF NOT EXISTS idx_appointments_payment_status ON appointments (payment_status);

