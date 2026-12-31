import { Balance } from "@garizs/dnd-ui/Cost";
import { resourceStock, type StockProps } from "../rules/resourceView";

/** What is left in a pool of this hero, with its sign and owner. */
export const HeroBalance = (props: StockProps) => <Balance {...resourceStock(props)}/>;
