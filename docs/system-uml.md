# Distributed small farms: full system UML

Everything that could touch an operation of several small farms sharing a
holding, an aggregation hub and customers. Agren today covers only a slice
(Flock, DailyLog, CropBed, Customer, Sale/Order, Account, Presale, MonthlyReport).
The rest is the map for what may come later. Use it to decide scope, not as a build list.

Packages:

- **Holding:** the owner layer and investors. It reads reports and never writes into a farm.
- **FarmNetwork:** what happens on the land.
- **SupplyChain:** inputs coming in.
- **Logistics:** eggs and produce going out, with lot traceability.
- **Commerce:** who buys, and how.
- **Finance:** money, debt and plans.
- **People:** staff and tasks.
- **AssetsAndData:** equipment, sensors and weather.
- **Compliance:** certifications and inspections.
- **Reporting:** the shared monthly standard output.
- **LandContracts:** parcels, lease-to-own contracts, land valuations and
  the contract portfolio.
- **Investment** *(future idea)*: units in a farm, a project or the whole
  network, priced from the farms' monthly results. Needs legal review
  (Ley Fintech / CNBV) before any public offer. See docs/brief.md.

Who uses which part (the three portals):

| Portal | Main packages |
|---|---|
| Operator | FarmNetwork (DailyLog, PaddockMove, HealthEvent), People (Task) |
| Investor | Reporting, Finance (Budget, Projection), Holding, Investment |
| Investor: contracts | LandContracts |
| Customer | Commerce (Subscription, Order, Product), Logistics (Delivery) |

```mermaid
classDiagram
direction TB

namespace Holding {
  class Organization {
    +name
    +legal_type
  }
  class Portfolio {
    +goals
    +allocate_capital()
    +allocate_hours()
  }
  class Investor {
    +name
    +voting_rights
  }
  class FundingRound {
    +name
    +closed_on
    +amount
  }
}

namespace FarmNetwork {
  class Farm {
    +name
    +region
    +status
  }
  class Site {
    +area_m2
    +has_internet
    +geo
  }
  class Paddock {
    +area_m2
    +rest_days
  }
  class Flock {
    +hens_placed
    +placed_on
    +breed
  }
  class DailyLog {
    +date
    +eggs
    +rejected
    +deaths
    +feed_kg
    +flock_condition
  }
  class HealthEvent {
    +date
    +diagnosis
    +treatment
  }
  class CropBed {
    +code
    +area_m2
  }
  class Planting {
    +crop
    +sown_on
    +expected_harvest
  }
  class Harvest {
    +date
    +qty_kg
  }
  class WasteStream {
    +type
    +kg
  }
  class PaddockMove {
    +date
    +from_paddock
    +to_paddock
  }
}

namespace SupplyChain {
  class Supplier {
    +name
    +category
  }
  class PurchaseOrder {
    +date
    +status
    +total
  }
  class InputItem {
    +name
    +unit
  }
  class InventoryLot {
    +qty
    +received_on
    +expires_on
  }
}

namespace Logistics {
  class Hub {
    +name
    +cold_storage
  }
  class PackingRun {
    +date
    +units_packed
  }
  class ProductLot {
    +trace_code
    +packed_on
    +best_before
  }
  class Route {
    +day_of_week
    +zone
  }
  class Delivery {
    +date
    +status
    +proof
  }
  class Vehicle {
    +plate
    +capacity
  }
}

namespace Commerce {
  class Customer {
    +name
    +type
    +zone
  }
  class Subscription {
    +plan
    +qty_per_week
    +status
  }
  class Order {
    +date
    +status
  }
  class OrderLine {
    +qty
    +unit_price
  }
  class Product {
    +sku
    +name
    +unit
  }
  class Channel {
    +name
    +fee_pct
  }
  class Presale {
    +total_value
    +months
    +balance()
  }
}

namespace Finance {
  class Account {
    +name
    +currency
  }
  class Transaction {
    +date
    +kind
    +category
    +amount
  }
  class Invoice {
    +number
    +tax_id
    +total
  }
  class Payment {
    +date
    +method
    +amount
  }
  class Loan {
    +principal
    +rate
    +royalty_pct
  }
  class Budget {
    +period
    +assumptions
  }
  class Projection {
    +scenario
    +horizon_months
  }
}

namespace People {
  class Person {
    +name
    +contact
  }
  class RoleAssignment {
    +role
    +from
    +to
  }
  class Task {
    +due
    +status
  }
  class TimeEntry {
    +week
    +hours
  }
}

namespace AssetsAndData {
  class Equipment {
    +name
    +bought_on
    +value
  }
  class MaintenanceEvent {
    +date
    +cost
  }
  class Sensor {
    +type
    +unit
  }
  class Reading {
    +timestamp
    +value
  }
  class WeatherFeed {
    +source
  }
}

namespace Compliance {
  class Regulator {
    +name
  }
  class Certification {
    +scheme
    +valid_until
  }
  class Inspection {
    +date
    +result
  }
}

namespace LandContracts {
  class Parcel {
    +area_m2
    +zone
    +water
    +road_access
    +soil
  }
  class LeaseOptionContract {
    +starts_on
    +ends_on
    +monthly_rent
    +option_price
    +rent_credit_pct
    +remaining_months()
    +remaining_balance()
  }
  class RentPayment {
    +date
    +amount
    +credited_to_option
  }
  class LandValuation {
    +date
    +value_per_m2
    +method
  }
  class ContractPortfolio {
    +total_obligation()
    +total_option_value()
    +estimated_equity()
  }
}

namespace Investment {
  class Offering {
    +scope
    +units_issued
    +launch_price
  }
  class UnitValuation {
    +date
    +unit_price
    +method
  }
  class Position {
    +units
    +avg_cost
  }
  class Distribution {
    +date
    +per_unit
  }
}

namespace Reporting {
  class MonthlyReport {
    +period
    +revenue
    +costs
    +cash_end
    +runway
  }
  class KPI {
    +name
    +actual
    +plan
  }
}

Organization "1" *-- "1" Portfolio
Organization "1" o-- "*" Farm : operates
Investor "*" --> "*" FundingRound : invests in
FundingRound "*" --> "1" Organization : funds
FundingRound "1" o-- "0..*" Loan : tranche
FundingRound "1" o-- "0..1" Presale : tranche
Portfolio "1" --> "*" MonthlyReport : reads

Farm "1" *-- "*" Site
Site "1" *-- "*" Paddock
Site "1" *-- "*" CropBed
Paddock "1" o-- "0..1" Flock : grazes
Flock "1" *-- "*" DailyLog
Flock "1" *-- "*" HealthEvent
CropBed "1" *-- "*" Planting
Planting "1" *-- "*" Harvest
Farm "1" --> "*" WasteStream

Supplier "1" --> "*" PurchaseOrder
PurchaseOrder "1" *-- "*" InventoryLot : receives
InventoryLot "*" --> "1" InputItem
InventoryLot "*" --> "1" Site : stored at
DailyLog "*" --> "*" InventoryLot : consumes

Hub "1" *-- "*" PackingRun
PackingRun "1" *-- "*" ProductLot : creates
ProductLot "*" --> "*" DailyLog : sourced from
ProductLot "*" --> "*" Harvest : sourced from
ProductLot "*" --> "1" Product
Vehicle "1" --> "*" Route
Route "1" *-- "*" Delivery

Customer "1" --> "*" Subscription
Subscription "1" --> "*" Order : generates
Customer "1" --> "*" Order
Order "1" *-- "*" OrderLine
OrderLine "*" --> "1..*" ProductLot : fulfilled by
Order "*" --> "1" Channel
Delivery "*" --> "1" Order
Presale "1" --> "*" Delivery : settled by

Order "1" --> "0..1" Invoice
Invoice "1" --> "*" Payment
Payment "*" --> "1" Account
Transaction "*" --> "1" Account
Farm "1" --> "*" Account
Loan "*" --> "1" Account : disbursed to
Budget "*" --> "1" Farm : plans

Person "1" --> "*" RoleAssignment
RoleAssignment "*" --> "1" Farm
Task "*" --> "1" Person : assigned to
DailyLog "*" --> "1" Person : entered by
TimeEntry "*" --> "1" Person
TimeEntry "*" --> "1" Farm

Equipment "*" --> "1" Site
Equipment "1" *-- "*" MaintenanceEvent
Sensor "*" --> "1" Site
Sensor "1" *-- "*" Reading
WeatherFeed "1" --> "*" Site

Regulator "1" --> "*" Inspection
Certification "*" --> "1" Farm
Inspection "*" --> "1" Certification

MonthlyReport "*" --> "1" Farm
MonthlyReport "1" *-- "3..*" KPI
KPI "*" --> "1" Budget : plan from

Flock "1" *-- "*" PaddockMove
PaddockMove "*" --> "1" Paddock
Projection "*" --> "1" Budget : based on
Organization "1" *-- "1" ContractPortfolio
ContractPortfolio "1" o-- "*" LeaseOptionContract
Farm "1" --> "1..*" LeaseOptionContract : occupies via
LeaseOptionContract "*" --> "1" Parcel
Site "*" --> "1" Parcel : located on
Parcel "1" *-- "*" LandValuation
LeaseOptionContract "1" *-- "*" RentPayment
RentPayment "*" --> "1" Account : paid from

Offering "*" --> "1..*" Farm : backed by
Offering "1" *-- "*" UnitValuation : price history
UnitValuation "*" --> "*" MonthlyReport : computed from
Investor "1" --> "*" Position
Position "*" --> "1" Offering
Offering "1" --> "*" Distribution
Distribution "*" --> "1" Account : paid from
```

Notation: `*--` means a part that can't exist without its owner, `o--` means a part that can exist on its own, and `-->` is an ordinary link. Numbers are how many of each side (1, 0..1, `*` = many).
