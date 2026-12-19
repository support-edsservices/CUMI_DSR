/* Import Register – master tables (one table per master list).
   MySQL 8. Select your database first:  USE cumi;

   Table               -> used by register column(s)
   DivisionMaster      -> Shipment.Div
   VendorMaster        -> PurchaseOrder.VendorCode + VendorName
   PaymentTermMaster   -> PurchaseOrder.PaymentTerms
   IncoTermMaster      -> PurchaseOrder.IncoTerms
   CurrencyMaster      -> POCurrency, ProformaInvoiceCurrency, CommercialInvoiceCurrency, BOECurrency, BOACurrency
   PortMaster          -> Transport.PortOfDispatch, Transport.PortOfDelivery, BillOfEntry.Port, ScripDetails.ScripPort
   CountryMaster       -> PurchaseOrder.CountryOfOrigin
   FreightForwarderMaster -> Transport.FreightForwarderName
   VesselMaster        -> Transport.VesselFlightName

   Duty type is NOT a table: it is a fixed select (Deferred / Normal).
*/

-- 1. Division
CREATE TABLE IF NOT EXISTS DivisionMaster (
    Id         INT          NOT NULL AUTO_INCREMENT,
    Name       VARCHAR(50)  NOT NULL,
    IsActive   TINYINT(1)   NOT NULL DEFAULT 1,
    CreatedBy  VARCHAR(20)  NULL,
    CreatedAt  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UpdatedAt  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (Id),
    UNIQUE KEY uq_division_name (Name)
);

-- 2. Vendor (code + name)
CREATE TABLE IF NOT EXISTS VendorMaster (
    Id         INT          NOT NULL AUTO_INCREMENT,
    Code       VARCHAR(30)  NULL,          -- vendor code
    Name       VARCHAR(200) NOT NULL,      -- vendor name
    IsActive   TINYINT(1)   NOT NULL DEFAULT 1,
    CreatedBy  VARCHAR(20)  NULL,
    CreatedAt  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UpdatedAt  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (Id),
    UNIQUE KEY uq_vendor_name (Name),
    UNIQUE KEY uq_vendor_code (Code)       -- NULL allowed many times
);

-- 3. Payment terms
CREATE TABLE IF NOT EXISTS PaymentTermMaster (
    Id         INT          NOT NULL AUTO_INCREMENT,
    Name       VARCHAR(200) NOT NULL,
    IsActive   TINYINT(1)   NOT NULL DEFAULT 1,
    CreatedBy  VARCHAR(20)  NULL,
    CreatedAt  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UpdatedAt  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (Id),
    UNIQUE KEY uq_payment_term_name (Name)
);

-- 4. Inco terms
CREATE TABLE IF NOT EXISTS IncoTermMaster (
    Id         INT          NOT NULL AUTO_INCREMENT,
    Name       VARCHAR(200) NOT NULL,
    IsActive   TINYINT(1)   NOT NULL DEFAULT 1,
    CreatedBy  VARCHAR(20)  NULL,
    CreatedAt  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UpdatedAt  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (Id),
    UNIQUE KEY uq_incoterm_name (Name)
);

-- 5. Currency (INR, USD, AED ...)
CREATE TABLE IF NOT EXISTS CurrencyMaster (
    Id         INT            NOT NULL AUTO_INCREMENT,
    Name       VARCHAR(3)     NOT NULL,      -- 3-letter code
    RateINR    DECIMAL(12, 4) NOT NULL DEFAULT 1.0000, -- INR equivalent per 1 unit
    IsActive   TINYINT(1)     NOT NULL DEFAULT 1,
    CreatedBy  VARCHAR(20)  NULL,
    CreatedAt  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UpdatedAt  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (Id),
    UNIQUE KEY uq_currency_name (Name)
);

-- 6. Port
CREATE TABLE IF NOT EXISTS PortMaster (
    Id         INT          NOT NULL AUTO_INCREMENT,
    Name       VARCHAR(100) NOT NULL,
    IsActive   TINYINT(1)   NOT NULL DEFAULT 1,
    CreatedBy  VARCHAR(20)  NULL,
    CreatedAt  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UpdatedAt  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (Id),
    UNIQUE KEY uq_port_name (Name)
);

-- 7. Country
CREATE TABLE IF NOT EXISTS CountryMaster (
    Id         INT          NOT NULL AUTO_INCREMENT,
    Name       VARCHAR(100) NOT NULL,
    IsActive   TINYINT(1)   NOT NULL DEFAULT 1,
    CreatedBy  VARCHAR(20)  NULL,
    CreatedAt  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UpdatedAt  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (Id),
    UNIQUE KEY uq_country_name (Name)
);

-- 8. Freight forwarder
CREATE TABLE IF NOT EXISTS FreightForwarderMaster (
    Id         INT          NOT NULL AUTO_INCREMENT,
    Name       VARCHAR(200) NOT NULL,
    IsActive   TINYINT(1)   NOT NULL DEFAULT 1,
    CreatedBy  VARCHAR(20)  NULL,
    CreatedAt  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UpdatedAt  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (Id),
    UNIQUE KEY uq_freight_forwarder_name (Name)
);

-- 9. Vessel / flight
CREATE TABLE IF NOT EXISTS VesselMaster (
    Id         INT          NOT NULL AUTO_INCREMENT,
    Name       VARCHAR(150) NOT NULL,
    IsActive   TINYINT(1)   NOT NULL DEFAULT 1,
    CreatedBy  VARCHAR(20)  NULL,
    CreatedAt  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UpdatedAt  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (Id),
    UNIQUE KEY uq_vessel_name (Name)
);


CREATE TABLE IF NOT EXISTS CHAAgentMaster (
    Id         INT          NOT NULL AUTO_INCREMENT,
    Code       VARCHAR(30)  NULL,          -- CHA agent vendor code
    Name       VARCHAR(200) NOT NULL,      -- CHA agent name
    IsActive   TINYINT(1)   NOT NULL DEFAULT 1,
    CreatedBy  VARCHAR(20)  NULL,
    CreatedAt  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UpdatedAt  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (Id),
    UNIQUE KEY uq_cha_agent_name (Name),
    UNIQUE KEY uq_cha_agent_code (Code)    -- NULL allowed many times
);


USE importregistrycumi;
-- 11. Supplier
CREATE TABLE IF NOT EXISTS SupplierMaster (
    Id         INT          NOT NULL AUTO_INCREMENT,
    Name       VARCHAR(200) NOT NULL,
    IsActive   TINYINT(1)   NOT NULL DEFAULT 1,
    CreatedBy  VARCHAR(20)  NULL,
    CreatedAt  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UpdatedAt  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (Id),
    UNIQUE KEY uq_supplier_name (Name)
);
-- 12. Material
CREATE TABLE IF NOT EXISTS MaterialMaster (
    Id         INT          NOT NULL AUTO_INCREMENT,
    Name       VARCHAR(200) NOT NULL,
    IsActive   TINYINT(1)   NOT NULL DEFAULT 1,
    CreatedBy  VARCHAR(20)  NULL,
    CreatedAt  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UpdatedAt  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (Id),
    UNIQUE KEY uq_material_name (Name)
);





/* ── Starter values (safe to re-run: INSERT IGNORE skips duplicates) ── */

INSERT IGNORE INTO CurrencyMaster (Name) VALUES
 ('INR'),('USD'),('AED'),('EUR'),('GBP'),('JPY'),('CNY'),('SGD'),('CHF'),('AUD');

INSERT IGNORE INTO IncoTermMaster (Name) VALUES
 ('EXW'),('FCA'),('FAS'),('FOB'),('CFR'),('CIF'),('CPT'),('CIP'),('DAP'),('DPU'),('DDP');


/* ── Optional: copy values already typed in the register into the masters ──
   Run once after creating the tables so old shipments stay selectable.     */

INSERT IGNORE INTO DivisionMaster (Name)
SELECT DISTINCT TRIM(`Div`) FROM Shipment WHERE TRIM(COALESCE(`Div`,'')) <> '';

INSERT IGNORE INTO VendorMaster (Code, Name)
SELECT MIN(NULLIF(TRIM(VendorCode),'')), TRIM(VendorName)
FROM PurchaseOrder WHERE TRIM(COALESCE(VendorName,'')) <> ''
GROUP BY TRIM(VendorName);

INSERT IGNORE INTO PaymentTermMaster (Name)
SELECT DISTINCT TRIM(PaymentTerms) FROM PurchaseOrder WHERE TRIM(COALESCE(PaymentTerms,'')) <> '';

INSERT IGNORE INTO IncoTermMaster (Name)
SELECT DISTINCT LEFT(TRIM(IncoTerms),200) FROM PurchaseOrder WHERE TRIM(COALESCE(IncoTerms,'')) <> '';

INSERT IGNORE INTO CountryMaster (Name)
SELECT DISTINCT TRIM(CountryOfOrigin) FROM PurchaseOrder WHERE TRIM(COALESCE(CountryOfOrigin,'')) <> '';

INSERT IGNORE INTO CurrencyMaster (Name)
SELECT DISTINCT UPPER(TRIM(c)) FROM (
    SELECT POCurrency AS c FROM PurchaseOrder
    UNION SELECT ProformaInvoiceCurrency FROM ProformaInvoice
    UNION SELECT CommercialInvoiceCurrency FROM CommercialInvoice
    UNION SELECT BOECurrency FROM BillOfEntry
    UNION SELECT BOACurrency FROM BankDetails
) x WHERE TRIM(COALESCE(c,'')) <> '' AND CHAR_LENGTH(TRIM(c)) <= 3;

INSERT IGNORE INTO PortMaster (Name)
SELECT DISTINCT TRIM(p) FROM (
    SELECT PortOfDispatch AS p FROM Transport
    UNION SELECT PortOfDelivery FROM Transport
    UNION SELECT Port FROM BillOfEntry
    UNION SELECT ScripPort FROM ScripDetails
) x WHERE TRIM(COALESCE(p,'')) <> '';

INSERT IGNORE INTO FreightForwarderMaster (Name)
SELECT DISTINCT TRIM(FreightForwarderName) FROM Transport WHERE TRIM(COALESCE(FreightForwarderName,'')) <> '';

INSERT IGNORE INTO VesselMaster (Name)
SELECT DISTINCT TRIM(VesselFlightName) FROM Transport WHERE TRIM(COALESCE(VesselFlightName,'')) <> '';

-- database/payment_term_rule.sql
USE importregistrycumi;  -- use the database named in MASTER_DB, if different

ALTER TABLE PaymentTermMaster
    ADD COLUMN Percentage DECIMAL(5,2) NULL AFTER Name,
    ADD COLUMN Days INT NULL AFTER Percentage,
    ADD COLUMN Basis VARCHAR(10) NULL AFTER Days;