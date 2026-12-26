import { birdsong, RATE } from "./birds.js";

const channels = birdsong();
postMessage({ rate: RATE, channels }, channels.map(channel => channel.buffer));
