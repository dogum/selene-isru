import type { HaulResult } from "@selene-isru/engine";
import { formatQtyProse, formatQtyText } from "../../lib/format";
import { LANDER_FUELS } from "../../lib/landerFuel";
import { useStore } from "../../state/store";

/**
 * Cargo that comes down from orbit on the plant's own propellant: what it
 * costs, what it is worth against the gear ratio, and whether the campaign
 * gains. Every number is an engine output.
 */
export function HauledCargo({ haul }: { haul: HaulResult }): React.JSX.Element {
  const landerFuel = useStore((s) => s.params.landerFuel);
  const { campaign, refuel, depot } = useStore((s) => s.result);
  const landings = haul.landingKg.filter((kg) => kg > 0).length;
  const gains = haul.netLeoGainKg >= 0;

  return (
    <div className="panel-section refuel-demand">
      <div className="panel-header">
        CARGO ON LUNAR PROPELLANT
        <span className="num">{gains ? "GAINS" : "COSTS"} {formatQtyText(Math.abs(haul.netLeoGainKg), "kg")} IN LEO</span>
      </div>

      <div className="campaign-cards refuel-cards">
        <div>
          <span>LEO MASS PER KG LANDED</span>
          <strong className="num">{haul.leoPerLandedKg.toFixed(1)}</strong>
          <small>{campaign.leoMassPerLandedKg.toFixed(1)} on a lander used once</small>
        </div>
        <div>
          <span>LEO SAVED PER KG BURNED</span>
          <strong className="num">{haul.leoSavedPerProductKg.toFixed(1)}</strong>
          <small>{depot === null ? "the gear ratio" : "selling it in orbit"} credits {depot === null ? campaign.creditPerProductKg : campaign.creditPerProductKg.toFixed(1)}</small>
        </div>
        <div>
          <span>HAULED</span>
          <strong className="num">{formatQtyText(haul.cargoKg, "kg")}</strong>
          <small>{haul.flights.toFixed(1)} flights over the campaign</small>
        </div>
        <div>
          <span>PROPELLANT PER FLIGHT</span>
          <strong className="num">{formatQtyText(haul.propellantPerFlightKg, "kg")}</strong>
          <small>
            {haul.earthFuelPerFlightKg > 0 ? `${formatQtyProse(haul.earthFuelPerFlightKg, "kg")} of it ${LANDER_FUELS[landerFuel].name} from Earth` : "all made by the plant"}
          </small>
        </div>
      </div>

      <p className="panel-caption">
        Launch vehicles stop in the staging orbit, and a reusable lander refuelled at the plant brings the cargo down. It lands{" "}
        {Math.round(haul.supplyShare * 100)}% of the spares{campaign.feedKgPerYear > 0 ? " and feed" : ""}
        {haul.supplyFromOutputDays > 0 ? ", from the first sortie after full output," : ""}
        {landings > 0 ? ` and cargo for ${landings} later landing${landings === 1 ? "" : "s"} of the plant` : ""}, {formatQtyProse(haul.netCargoKg, "kg")} at a time.{" "}
        {refuel === null
          ? `The ${formatQtyProse(haul.productBurnedKg, "kg")} it burns is no longer ${depot === null ? "credited as product" : "sold to the depot"}, ${haul.landerLeoKg > 0 ? `and sending the lander takes ${formatQtyProse(haul.landerLeoKg, "kg")} in LEO` : `and the depot's tankers do the flying${depot !== null && depot.haulTankers > 0 ? `, with ${depot.haulTankers} more of them than the sales need` : ""}`}. ${
              gains
                ? "The campaign still comes out ahead."
                : "The campaign comes out behind: this ledger assumes a buyer for every kilogram, and pays more for it."
            } The return ratio can rise either way, because less is spent.`
          : `It uses the lander the demand already has, and only product its sorties leave over, so it costs no credited product. The stores below show the sorties' draw alone.`}
      </p>
    </div>
  );
}
