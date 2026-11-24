
package com.csc131.binbackend;

import com.csc131.binbackend.bins.Bin;
import com.csc131.binbackend.bins.BinService;
import com.csc131.binbackend.bins.BinRepository;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import com.csc131.binbackend.users.UserRepository;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

@SpringBootTest
class BinBackendApplicationTests {
    @MockitoBean
    private UserRepository userRepository;
    private BinService service;

    @MockitoBean
    private JdbcTemplate jdbcTemplate;

    @MockitoBean
    private BinRepository binRepository;

    private static final String BIN_ID =
            "00000000000000000000000000000001";

    private static final String WRONG_ID =
            "00000000000000000000000000000002";

    private static final String MISSING_ID =
            "00000000000000000000000000000099";

    @BeforeEach
    void setUp() {
        service = new BinService(binRepository);

        service.addBin(
                new Bin(
                        BIN_ID,
                        "Bin 1",
                        "Original location",
                        38.55,
                        -121.75
                )
        );
    }

    @Test
    void contextLoads() {
    }

    @Test
    void updateBinUpdatesBinManagementFields() {
        Bin updated = new Bin(
                BIN_ID,
                "Bin 1",
                "Updated location",
                38.56,
                -121.76
        );

        Bin result = service.updateBin(BIN_ID, updated);

        assertEquals(
                "Updated location",
                result.getDescription()
        );
        assertEquals(38.56, result.getLat());
        assertEquals(-121.76, result.getLon());
        assertEquals("updateBin", result.getLastAction());
        assertEquals("BinService", result.getLastModifiedBy());
        assertNotNull(result.getLastModifiedAt());
    }

    @Test
    void updateBinRejectsNullAndMismatchedBins() {
        assertThrows(
                IllegalArgumentException.class,
                () -> service.updateBin(BIN_ID, null)
        );

        Bin wrongId = new Bin(
                WRONG_ID,
                "Bin 2",
                "Wrong bin",
                38.55,
                -121.75
        );

        assertThrows(
                IllegalArgumentException.class,
                () -> service.updateBin(BIN_ID, wrongId)
        );
    }

    @Test
    void setBinActiveChangesStateAndRecordsAction() {
        Bin result = service.setBinActive(BIN_ID, false);

        assertFalse(result.isActive());
        assertEquals(
                "deactivateBin",
                result.getLastAction()
        );
        assertNotNull(result.getLastModifiedAt());

        result = service.setBinActive(BIN_ID, true);

        assertTrue(result.isActive());
        assertEquals(
                "activateBin",
                result.getLastAction()
        );
    }

    @Test
    void relocateBinUpdatesLocationAndRecordsAction() {
        Bin result = service.relocateBin(
                BIN_ID,
                "New location",
                39.10,
                -120.25
        );

        assertEquals(
                "New location",
                result.getDescription()
        );
        assertEquals(39.10, result.getLat());
        assertEquals(-120.25, result.getLon());
        assertEquals(
                "relocateBin",
                result.getLastAction()
        );
        assertNotNull(result.getLastModifiedAt());
    }

    @Test
    void binManagementMethodsRejectMissingBins() {
        Bin update = new Bin(
                MISSING_ID,
                "Bin 99",
                "Missing",
                38.55,
                -121.75
        );

        assertThrows(
                IllegalArgumentException.class,
                () -> service.updateBin(MISSING_ID, update)
        );

        assertThrows(
                IllegalArgumentException.class,
                () -> service.setBinActive(MISSING_ID, true)
        );

        assertThrows(
                IllegalArgumentException.class,
                () -> service.relocateBin(
                        MISSING_ID,
                        "Missing",
                        38.55,
                        -121.75
                )
        );
    }

    @Test
    void relocateBinRejectsInvalidLocationData() {
        assertThrows(
                IllegalArgumentException.class,
                () -> service.relocateBin(
                        BIN_ID,
                        null,
                        38.55,
                        -121.75
                )
        );

        assertThrows(
                IllegalArgumentException.class,
                () -> service.relocateBin(
                        BIN_ID,
                        "Invalid latitude",
                        91,
                        -121.75
                )
        );

        assertThrows(
                IllegalArgumentException.class,
                () -> service.relocateBin(
                        BIN_ID,
                        "Invalid longitude",
                        38.55,
                        181
                )
        );
    }

    // Verify that invalid UUIDs are rejected
    @Test
    void rejectsInvalidUuid() {
        assertThrows(
                IllegalArgumentException.class,
                () -> service.getBinById("123")
        );
    }

    // Verify that a bin can be retrieved using its UUID
    @Test
    void retrievesBinByUuid() {
        Bin result = service.getBinById(BIN_ID)
                .orElseThrow();

        assertEquals(BIN_ID, result.getUuid());
        assertEquals("Bin 1", result.getName());
    }
}
