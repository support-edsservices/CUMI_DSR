-- Migration: PO_No on child tables, PaymentStatus on PurchaseOrder, and separate BL No / BL Date
-- Apply to your CUMI database before deploying the updated backend/frontend.

-- 1. PurchaseOrder: add PaymentStatus only
ALTER TABLE PurchaseOrder
    ADD COLUMN PaymentStatus VARCHAR(20) NULL AFTER ExpectedDateETA;

-- 2. Transport: add separate general BLNo and BLDate columns
ALTER TABLE Transport
    ADD COLUMN BLNo VARCHAR(50) NULL AFTER ShipmentNo,
    ADD COLUMN BLDate DATE NULL AFTER BLNo;

-- 3. Link all PO-dependent child tables to PurchaseOrder via PO_No
ALTER TABLE ProformaInvoice
    ADD COLUMN PO_No VARCHAR(50) NULL AFTER ShipmentNo

ALTER TABLE CommercialInvoice
    ADD COLUMN PO_No VARCHAR(50) NULL AFTER ShipmentNo

ALTER TABLE BillOfEntry
    ADD COLUMN PO_No VARCHAR(50) NULL AFTER ShipmentNo

ALTER TABLE Transport
    ADD COLUMN PO_No VARCHAR(50) NULL AFTER ShipmentNo

ALTER TABLE PaymentBank
    ADD COLUMN PO_No VARCHAR(50) NULL AFTER ShipmentNo


ALTER TABLE BankDetails
    ADD COLUMN PO_No VARCHAR(50) NULL AFTER ShipmentNo

ALTER TABLE GRNDocuments
    ADD COLUMN PO_No VARCHAR(50) NULL AFTER ShipmentNo

ALTER TABLE LetterOfCredit
    ADD COLUMN PO_No VARCHAR(50) NULL AFTER ShipmentNo

ALTER TABLE Freight
    ADD COLUMN PO_No VARCHAR(50) NULL AFTER ShipmentNo

ALTER TABLE EPCG
    ADD COLUMN PO_No VARCHAR(50) NULL AFTER ShipmentNo

ALTER TABLE ScripDetails
    ADD COLUMN PO_No VARCHAR(50) NULL AFTER ShipmentNo


ALTER TABLE CHAAgent
    ADD COLUMN PO_No VARCHAR(50) NULL AFTER ShipmentNo

