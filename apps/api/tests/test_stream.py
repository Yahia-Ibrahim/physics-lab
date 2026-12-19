import struct

from fastapi.testclient import TestClient
import pytest

from app.services.simulation_service import simulation_service

from app.main import app


def test_run_streams_initial_state_and_batches():
    client = TestClient(app)
    response = client.post("/api/v1/celestial/simulations", json={
        "bodies": [
            {"name": "primary", "mass": 1, "radius": 0.1, "position": [0, 0, 0]},
            {"name": "orbiter", "mass": 0.001, "radius": 0.1,
             "position": [2, 0, 0], "velocity": [0, 0.7, 0]},
        ],
        "time_step": 0.02,
        "batch_steps": 3,
        "max_batches": 2,
    })
    assert response.status_code == 201
    path = response.json()["stream_url"]

    with client.websocket_connect(path) as socket:
        initial = socket.receive_json()
        first = socket.receive_json()
        second = socket.receive_json()
        completed = socket.receive_json()

    assert initial["type"] == "initialized"
    assert initial["state"]["time"] == 0
    assert len(first["states"]) == 3
    assert first["states"][-1]["time"] == 0.06
    assert second["states"][-1]["time"] == 0.12
    assert second["states"][-1]["bodies"][1]["position"][1] > 0
    assert completed == {"type": "completed", "batches": 2}


def test_rejects_nonfinite_input():
    client = TestClient(app)
    response = client.post("/api/v1/celestial/simulations", json={
        "bodies": [{"name": "bad", "mass": "NaN", "radius": 1, "position": [0, 0, 0]}]
    })
    assert response.status_code == 422


def test_binary_batches_match_json_for_pipelined_pulls():
    config = {
        "flow": "pull", "batch_steps": 3, "max_batches": 2,
        "bodies": [
            {"name": "a", "mass": 1, "radius": 0.1, "position": [0, 0, 0]},
            {"name": "b", "mass": 0.01, "radius": 0.1,
             "position": [2, 1, 3], "velocity": [0, -0.5, 0.1]},
        ],
    }
    with TestClient(app) as client:
        def stream():
            return client.post("/api/v1/celestial/simulations", json=config).json()["stream_url"]

        with client.websocket_connect(stream()) as plain, \
                client.websocket_connect(stream() + "?batch_format=f64") as binary:
            assert binary.receive_json() == plain.receive_json()
            for index in range(2):
                for socket in (plain, binary):
                    socket.send_json({"type": "next", "index": index})
            for index in range(2):
                expected = plain.receive_json()
                payload = binary.receive_bytes()
                assert struct.unpack_from("<I", payload)[0] == expected["index"] == index
                rows = list(struct.iter_unpack("<13d", payload[4:]))
                assert len(rows) == 3
                for row, state in zip(rows, expected["states"]):
                    a, b = state["bodies"]
                    assert row == (state["time"], *a["position"], *b["position"],
                                   *a["velocity"], *b["velocity"])
            assert binary.receive_json() == plain.receive_json() == {"type": "completed", "batches": 2}


def test_pull_advances_only_on_ordered_requests():
    with TestClient(app) as client:
        created = client.post("/api/v1/celestial/simulations", json={
            "flow": "pull", "units": "km-kg-s", "max_batches": None,
            "time_step": 0.5, "batch_steps": 32,
            "bodies": [
                {"name": "A", "mass": 3e25, "radius": 180, "position": [0, 0, 0],
                 "velocity": [10, 20, 30]},
                {"name": "B", "mass": 3e25, "radius": 120, "position": [3000, 0, 0],
                 "velocity": [0, 40, 0]},
            ],
        }).json()
        run = simulation_service.get(created["simulation_id"])
        with client.websocket_connect(created["stream_url"]) as socket:
            assert socket.receive_json()["type"] == "initialized"
            assert run.simulation.current_time == 0
            for index in range(2):
                socket.send_json({"type": "next", "index": index})
                frame = socket.receive_json()
                assert frame["index"] == index
                assert len(frame["states"]) == 32
                assert frame["states"][0]["time"] == 16 * index + 0.5
                assert frame["states"][-1]["time"] == 16 * (index + 1)
                if index == 0:
                    assert frame["states"][0]["bodies"][0]["position"][0] == pytest.approx(5.028, abs=0.001)
            socket.send_json({"type": "next", "index": 1})
            assert socket.receive_json()["type"] == "error"
            assert run.simulation.current_time == 32
        assert simulation_service.get(created["simulation_id"]) is None
