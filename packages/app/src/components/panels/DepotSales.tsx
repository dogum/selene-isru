import type { DepotResult } from "@selene-isru/engine";
import { formatQtyProse, formatQtyText } from "../../lib/format";
import { LANDER_FUELS } from "../../lib/landerFuel";
import { useStore } from "../../state/store";

/**
 * The plant's propellant sold to a depot in orbit: what each tanker flight
 * leaves there, what it burns to do so, and what that makes a kilogram of
 * product worth. Every number is an engine output.
 */
export function DepotSales({ depot }: { depot: DepotResult }): React.JSX.Element {
  const { gearRatio, landerFuel, depotFlightsPerTanker } = useStore((s) => s.params);
  const fuel = LANDER_FUELS[landerFuel].name;
  const oxygenOnly = depot.earthFuelPerFlightKg > 0;
  const sold = oxygenOnly ? "oxygen" : `oxygen and ${fuel}`;
  const deliveredShare = depot.deliveredPerFlightKg / depot.productPerFlightKg;
  const share = Math.round(deliveredShare * 100);

  return (
    <div className="panel-section refuel-demand">
      <div className="panel-header">
        SOLD TO AN ORBITING DEPOT
        <span className="num">{formatQtyText(depot.deliveredKgPerYear, "kg/yr")} DELIVERED</span>
      </div>

      <div className="campaign-cards refuel-cards">
        <div>
          <span>LEO SAVED PER KG MADE</span>
          <strong className="num">{depot.leoSavedPerProductKg.toFixed(2)}</strong>
          <small>{gearRatio} if it were used on the surface</small>
        </div>
        <div>
          <span>LEFT IN ORBIT PER FLIGHT</span>
          <strong className="num">{formatQtyText(depot.deliveredPerFlightKg, "kg")}</strong>
          <small>of {formatQtyProse(depot.productPerFlightKg, "kg")} the flight takes</small>
        </div>
        <div>
          <span>FLIGHTS PER YEAR</span>
          <strong className="num">{depot.flightsPerYear.toFixed(1)}</strong>
          <small>
            by {depot.tankers} tanker{depot.tankers === 1 ? "" : "s"}, up to {depotFlightsPerTanker} a year each
          </small>
        </div>
        <div>
          <span>FUEL TAKEN FROM ORBIT</span>
          <strong className="num">{formatQtyText(depot.earthFuelKgPerYear, "kg/yr")}</strong>
          <small>{oxygenOnly ? `${fuel} from Earth, charged against the sale` : "none: the plant makes it"}</small>
        </div>
      </div>

      <div
        className="depot-split"
        role="img"
        aria-label={`Of each flight's ${formatQtyProse(depot.productPerFlightKg, "kg")} of product, ${share}% reaches the depot and ${100 - share}% is burned or lost`}
      >
        <span className="depot-split-delivered" style={{ flexGrow: deliveredShare }} />
        <span className="depot-split-burned" style={{ flexGrow: 1 - deliveredShare }} />
      </div>
      <div className="campaign-legend mono" aria-hidden="true">
        <span className="depot-key-delivered">REACHES THE DEPOT · {share}%</span>
        <span className="depot-key-burned">BURNED OR LOST GETTING IT THERE · {100 - share}%</span>
      </div>

      <p className="panel-caption">
        Each flight takes {formatQtyProse(depot.productPerFlightKg, "kg")} of {sold} from the plant and leaves{" "}
        {formatQtyProse(depot.deliveredPerFlightKg, "kg")} in the staging orbit.
        {oxygenOnly && ` The tanker comes down with ${formatQtyProse(depot.earthFuelPerFlightKg, "kg")} of ${fuel} for its next flight.`} A
        kilogram in that orbit takes {depot.orbitLeoPerKg.toFixed(1)} kg in low Earth orbit to send from Earth, so that is what a
        delivered kilogram saves. Sending the tankers takes {formatQtyProse(depot.tankersLeoKg, "kg")} in LEO. The depot itself, and
        who buys from it, are not modelled.
      </p>
    </div>
  );
}
