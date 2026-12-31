// Loaded before anything else: React looks for a page and the rules for a clock
// while they are being loaded.
import { installPage } from "./dom";
import { freeze } from "./freeze";

freeze();
installPage();
