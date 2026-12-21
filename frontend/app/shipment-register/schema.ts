// File: frontend/app/shipment-register/schema.ts
export type Row = Record<string, string>;
export type FormData = Record<string, Row[]>;
export type Field = { key: string; label: string; type: string; options: string[]; line: number };
export type Table = { name: string; title: string; fields: Field[] };

// Fields written on the same schema line belong together (e.g. Vendor name + Vendor code) -
// group by `line` before laying fields out, so a wrapping grid never splits them apart.
export function groupByLine(fields: Field[]): Field[][] {
  const byLine = new Map<number, Field[]>();
  fields.forEach((f) => {
    if (!byLine.has(f.line)) byLine.set(f.line, []);
    byLine.get(f.line)!.push(f);
  });
  return Array.from(byLine.values());
}

// "Column:Label:type" separated by "|". type: d = date, n = number, c = yes/no tick, f = file attachment, s=A,B = dropdown
// Each string in the list is one line on the form, so keep related fields together (4 at most).
const t = (name: string, title: string, lines: string[]): Table => {
  const specs = lines.map((l) => l.split('|'));
  const last = specs[specs.length - 1];
  if (last.length < 4) last.push('AttachmentLink:Attachment link:f');
  else specs.push(['AttachmentLink:Attachment link:f']);
  return {
    name,
    title,
    fields: specs.flatMap((parts, line) =>
      parts.map((part) => {
        const [key, label, type = 't'] = part.split(':');
        return { key, label, type: type[0], options: type.startsWith('s=') ? type.slice(2).split(',') : [], line };
      })
    ),
  };
};
const YN = 's=YES,NO';

// In the same order as the 14 database tables
export const TABLES: Table[] = [
  t('Shipment', 'Shipment', [
    'ShipmentNo:Shipment no|Category:Category:s=Alumina,Non Alumina|Div:Division|Status:Status:s=Pending Shipment,In Transit,At Port,Customs Clearance,Arrived',
    'Material:Material',
  ]),
  t('PurchaseOrder', 'Purchase order', [
    'PONumber:PO number|POCreatedDate:PO created date:d|POAuthDate:PO authorised date:d',
    'VendorName:Vendor name|VendorCode:Vendor code|CountryOfOrigin:Country of origin',
    'TotalPOValue:Total PO value:n|POCurrency:PO currency|ExchangeRate:Rate (₹ per 1 unit):n',
    'PaymentTerms:Payment terms|PaymentStatus:Payment status:s=Paid,Unpaid,Sample,Advance,Partial,2 Way,SR Date|HasProformaInvoice:Proforma invoice required:c',
    'IncoTerms:Inco terms:f|DeliveryDateETD:Delivery date (ETD):d|ExpectedDateETA:Expected date (ETA):d',
  ]),
  t('ProformaInvoice', 'Proforma invoice', [
    'ProformaInvoiceNo:Proforma invoice no|ProformaInvoiceDate:Proforma date:d',
    'ProformaInvoiceValue:Proforma value:n|ProformaInvoiceCurrency:Currency|IsPaymentCompleted:Payment completed:c',
  ]),
  t('CommercialInvoice', 'Commercial invoice', [
    'CommercialInvoiceNo:Invoice no|CommercialInvoiceDate:Invoice date:d',
    'CommercialInvoiceValue:Invoice value:n|CommercialInvoiceCurrency:Currency',
    'DueDays:Due days:n|DueDateOfPayment:Payment due date:d',
  ]),
  t('BillOfEntry', 'Bill of entry', [
    'BOENumber:BOE number|BOEDate:BOE date:d|Port:Port',
    'BOEValue:BOE value:n|BOECurrency:BOE currency',
    'DutyType:Duty type:s=Deferred,Normal|DutyTypeDate:Duty type date:d|DutyValue:Duty value:n',
    'DutyChallanNo:Duty challan no|PaidDate:Paid date:d',
    'CommunicateToAccounts:Communicate to accounts|CommunicatedDate:Communicated date:d',
  ]),
  t('Transport', 'Transport', [
    'ShipmentMode:Mode of shipment:s=Sea,Air,Courier,Road,Train|FreightForwarderName:Freight forwarder|Liner:Liner|VesselFlightName:Vessel / flight',
    'BLNo:BL no|BLDate:BL date:d',
    'BL_MAWBNo:MAWB no|BL_MAWBDate:MAWB date:d',
    'HBL_HAWBNo:HBL / HAWB no|HBL_HAWBDate:HBL / HAWB date:d',
    'PortOfDispatch:Port of dispatch|PortOfDelivery:Port of delivery',
  ]),
  t('PaymentBank', 'Payment workflow', [
    'PaymentWorkflowNo:Workflow no|PaymentWorkflowDate:Workflow date:d',
  ]),
  t('BankDetails', 'Bank details', [
    'BankAccNo:Bank account no|IBANNo:IBAN no|Swift:SWIFT',
    'BOAIdNo:BOA ID no|BOADate:BOA date:d|BOAValue:BOA value:n|BOACurrency:BOA currency',
    'RemittanceNo:Remittance no|RemittanceDate:Remittance date:d|RemittanceValue:Remittance value:n',
  ]),
  t('GRNDocuments', 'GRN and documents', [
    'GRNNumber:GRN number|GRNDate:GRN date:d|GRNValueInPOCurr:GRN value (PO currency):n',
    'CargoClearanceNo:Cargo clearance no|CargoClearanceDate:Cargo clearance date:d',
    `SupplierOrigInvoiceReceipt:Original invoice received:${YN}|SupplierInvoiceReceivedDate:Invoice received date:d|SupplierCOAReceipt:Supplier COA received:${YN}`,
    `FTAApplicable:FTA applicable:${YN}|FTAReceipt:FTA received:${YN}`,
    'CourierName:Courier name|CourierDocNumber:Courier doc number|CourierDocDate:Courier doc date:d',
  ]),
  t('LetterOfCredit', 'Letter of credit', [
    'LCRequestDate:LC request date:d|LCDraftDate:LC draft date:d|LCReleaseDate:LC release date:d',
    'LCOpeningCharges:LC opening charges:n|AmendmentCharges:Amendment charges:n',
  ]),
  t('Freight', 'Freight', [
    'ImportFreightCharges:Import freight charges:n',
  ]),
  t('EPCG', 'EPCG', [
    'EPCGNo:EPCG no|EPCGDate:EPCG date:d|EPCGValue:EPCG value:n',
    'UsageValue:Usage value:n|UsageDate:Usage date:d',
  ]),
  t('ScripDetails', 'Scrip details', [
    'ScripNo:Scrip no|ScripValue:Scrip value:n|ScripPort:Scrip port',
    'UsageValue:Usage value:n|UsageDate:Usage date:d',
  ]),
  t('CHAAgent', 'CHA agent', [
    'CHAAgentName:CHA agent name|CHAAgentVendorCode:CHA vendor code',
    'ClearingCharges:Clearing charges:n|DeliveryOrderCharges:Delivery order charges:n|CFS_AAICharges:CFS / AAI charges:n',
    'ImportDutyCharges:Import duty charges:n|LocalTransportCharges:Local transport charges:n',
    'Storage:Storage:n|Demurrage:Demurrage:n|Detention:Detention:n',
  ]),
];