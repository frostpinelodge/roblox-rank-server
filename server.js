const express = require('express');
const app = express();
app.use(express.json());

const GROUP_ID = "1062107118";
const API_KEY = process.env.ROBLOX_API_KEY;
const SHARED_SECRET = process.env.SHARED_SECRET;

const RANK_ROLE_IDS = {
	"Trainee": "786077056",
	"Chef": "788149019",
	"Host": "787324033",
	"Server": "788096025",
};

app.get('/', (req, res) => {
	res.send("Rank server is running.");
});

async function getMembership(userId) {
	const filter = encodeURIComponent(`user == 'users/${userId}'`);
	const url = `https://apis.roblox.com/cloud/v2/groups/${GROUP_ID}/memberships?maxPageSize=1&filter=${filter}`;

	const response = await fetch(url, {
		method: 'GET',
		headers: { 'x-api-key': API_KEY },
	});

	const data = await response.json();

	if (!response.ok) {
		throw { status: response.status, body: data };
	}

	if (!data.groupMemberships || data.groupMemberships.length === 0) {
		return null;
	}

	return data.groupMemberships[0];
}

app.post('/api/promote', async (req, res) => {
	const { secret, userId, rankName } = req.body;

	if (secret !== SHARED_SECRET) {
		return res.status(403).json({ error: "Forbidden" });
	}

	const newRoleId = RANK_ROLE_IDS[rankName];
	if (!newRoleId) {
		return res.status(400).json({ error: "Unknown rankName: " + rankName });
	}

	try {
		const membership = await getMembership(userId);

		if (!membership) {
			return res.status(404).json({ error: "User is not a member of the group" });
		}

		const currentRoleId = membership.role.split('/').pop();
		const traineeRoleId = RANK_ROLE_IDS["Trainee"];

		if (currentRoleId !== traineeRoleId) {
			return res.status(400).json({ error: "User is not currently Trainee, cannot promote", currentRoleId });
		}

		const unassignResponse = await fetch(
			`https://apis.roblox.com/cloud/v2/groups/${GROUP_ID}/memberships/${userId}:unassignRole`,
			{
				method: 'POST',
				headers: {
					'x-api-key': API_KEY,
					'Content-Type': 'application/json',
				},
				body: JSON.stringify({
					role: `groups/${GROUP_ID}/roles/${traineeRoleId}`,
				}),
			}
		);
		const unassignData = await unassignResponse.json();
		if (!unassignResponse.ok) {
			console.error("Unassign failed:", unassignData);
		}

		const assignResponse = await fetch(
			`https://apis.roblox.com/cloud/v2/groups/${GROUP_ID}/memberships/${userId}:assignRole`,
			{
				method: 'POST',
				headers: {
					'x-api-key': API_KEY,
					'Content-Type': 'application/json',
				},
				body: JSON.stringify({
					role: `groups/${GROUP_ID}/roles/${newRoleId}`,
				}),
			}
		);
		const assignData = await assignResponse.json();

		if (!assignResponse.ok) {
			console.error("Assign failed:", assignData);
			return res.status(assignResponse.status).json({ error: assignData });
		}

		return res.json({ success: true, data: assignData });
	} catch (err) {
		console.error("Request failed:", err);
		return res.status(err.status || 500).json({ error: err.body || "Internal error" });
	}
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Listening on port ${PORT}`));
