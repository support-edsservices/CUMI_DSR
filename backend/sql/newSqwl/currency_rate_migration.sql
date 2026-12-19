-- Migration: Add global default RateINR to CurrencyMaster, ExchangeRate to PurchaseOrder,
-- and a dedicated ShipmentCurrencyRate table (ShipmentNo + CurrencyCode + RateINR)
ALTER TABLE CurrencyMaster
  ADD COLUMN IF NOT EXISTS RateINR DECIMAL(12, 4) NOT NULL DEFAULT 1.0000 AFTER Name;

UPDATE CurrencyMaster SET RateINR = 1.0000 WHERE Name = 'INR';

ALTER TABLE PurchaseOrder
  ADD COLUMN IF NOT EXISTS ExchangeRate DECIMAL(12, 4) NULL AFTER POCurrency;

CREATE TABLE IF NOT EXISTS ShipmentCurrencyRate (
    Id           INT            NOT NULL AUTO_INCREMENT,
    ShipmentNo   VARCHAR(30)    NOT NULL,
    CurrencyCode VARCHAR(3)     NOT NULL,
    RateINR      DECIMAL(12, 4) NOT NULL,
    CreatedAt    DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UpdatedAt    DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (Id),
    UNIQUE KEY uq_shipment_currency (ShipmentNo, CurrencyCode),
    KEY idx_scr_shipment (ShipmentNo)
);
