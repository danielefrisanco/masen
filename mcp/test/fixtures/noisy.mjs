console.log("noise"); process.once("message", ({ widths }) => process.send({ drawn: { svg: "<svg/>", notes: [], pngs: widths.map((w) => Buffer.from([w])) } }));
